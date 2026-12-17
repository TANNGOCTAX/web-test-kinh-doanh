"""Từ thông tin nhân viên nhập -> tính phí (FeeEngine) -> quote.json -> file Word (bộ dựng của skill).

Quy tắc tính phí và dựng Word giữ nguyên như skill. File này chỉ nối các bước lại với nhau.
Kết quả make_quote có status:
  "ok"  -> có quote, tổng tiền, cảnh báo, cấp duyệt (có thể xuất Word)
  "hoi" -> thiếu thông tin / đúng mốc bậc / dịch vụ bị chặn: KHÔNG xuất, hiện câu hỏi cho nhân viên
"""
import json
import re
import threading

from .fee_engine import FeeEngine, load_pricing
from .quote_calc import QuoteError, quote_k3_ketoan, quote_lines
from word import build_quote as wb

_EXPORT_LOCK = threading.Lock()      # bộ dựng Word dùng biến toàn cục cho bảng giá: mỗi lần dựng một file

FORMS = {
    "k1": "Khuôn 1 — một dịch vụ, một mức phí",
    "k2": "Khuôn 2 — nhiều dịch vụ trong một báo phí",
    "k3_ketoan": "Khuôn 3 — kế toán, thuế hằng tháng (so sánh Gói 1/Gói 2)",
    "lk": "Khuôn 2-LK — báo phí liên kết 3 tầng",
    "sosach": "Báo phí dịch vụ sổ sách",
    "tamngung": "Báo phí dịch vụ tạm ngưng",
    "thanhlap": "Báo phí dịch vụ thành lập doanh nghiệp",
}
CAP3_CODES = {"BH04", "GTR1"}          # theo ghi chú "Cấp 3" trong bảng giá/skill
SECTOR_TICK = {"DV": "Dịch vụ", "TM": "Thương mại", "SX": "Sản xuất, xây dựng"}


def _k(v):
    return f"{v // 1000:,}".replace(",", ".")


def rev_dong(s):
    """Doanh thu -> số đồng (int) hoặc None.
    Chuỗi nhập trên web là ĐỒNG ('500000' hay '500.000' đều là 500 nghìn đồng); chuỗi có phần thập phân ('12,5') là dữ liệu cũ tính bằng tỷ.
    Số (int/float) truyền từ chương trình nhỏ hơn 1 triệu hiểu là tỷ đồng."""
    if isinstance(s, (int, float)) and not isinstance(s, bool):
        return round(s * 1_000_000_000) if 0 < s < 1_000_000 else round(s) or None
    t = str(s if s is not None else "").strip().replace(" ", "")
    if not t:
        return None
    if re.fullmatch(r"\d+[.,]\d{1,2}", t) or re.fullmatch(r"\d+,\d+", t):
        return round(float(t.replace(",", ".")) * 1_000_000_000)
    n = re.sub(r"\D", "", t)
    return int(n) if n else None


def norm_rev(d):
    """Đưa d['revenue'] về dạng chuỗi số đồng (không dấu chấm). Trả về chính d."""
    if d.get("revenue") not in (None, ""):
        n = rev_dong(d["revenue"])
        d["revenue"] = str(n) if n else ""
    return d


def _hoi(msgs):
    return {"status": "hoi", "hoi": [m for m in msgs if m]}


def _common(d):
    q = {"customer": {"name": d.get("customer_name", ""), "mst": d.get("mst", ""),
                      "contact": d.get("contact", ""), "phone": d.get("phone", "")}}
    for key in ("so_bao_phi", "ngay_phat_hanh", "thoi_gian_thuc_hien"):
        if d.get(key):
            q[key] = d[key]
    if d.get("nv_name") or d.get("nv_phone"):
        q["nguoi_phu_trach"] = {"name": d.get("nv_name", ""), "phone": d.get("nv_phone", "")}
    if d.get("uu_dai"):
        q["uu_dai"] = [x for x in d["uu_dai"] if x]
    # thông tin làm căn cứ tính phí (nhập ở phiếu tiếp nhận) -> điền vào mục 1 của báo phí ở mọi khuôn có mục này
    ki = {k: str(d[k]).strip() for k in ("sector", "revenue", "invoices", "years", "bookkeeper", "mst_status", "contract_no") if str(d.get(k) or "").strip()}
    for k in ("no_revenue", "contract"):
        if d.get(k):
            ki[k] = "1"
    if ki:
        q["khach_info"] = ki
    return q


def _discount(d, key=""):
    pct, amt = d.get(f"discount_pct{key}"), d.get(f"discount_amount{key}")
    if pct:
        return {"pct": float(pct) if "." in str(pct) else int(pct)}
    if amt:
        return {"amount": int(amt)}
    return None


def _int(v, default=0):
    return int(v) if v not in (None, "") else default


class QuoteService:
    def __init__(self, pricing=None):
        self.pricing = pricing or load_pricing()
        self.E = FeeEngine(self.pricing)

    # ------------------------------------------------------------------ một dòng dịch vụ (k1, k2)
    def _item_line(self, it, warns):
        r = self.E.item(it["code"], people=_int(it.get("people")), contracts=_int(it.get("contracts")),
                        codes=_int(it.get("codes")), variant=it.get("variant") or None, extra=_int(it.get("extra")))
        if r.get("blocked"):
            return None, r["blocked"]
        warns.extend(w for w in r.get("warnings", []) if w not in warns)
        line = {"code": it["code"], "name": r["name"], "amount": r["subtotal"]}
        extras = r["lines"][1:]
        if extras:
            sc = wb.SCOPE.get(it["code"])
            base = (sc["items"] if sc else self.pricing["services"][it["code"]].get("scope")) or []
            if sc and sc["status"] != "sourced":
                warns.append(f"Đầu việc của {it['code']} là bản nháp theo mẫu khuôn Tạm ngưng — Trưởng phòng duyệt/sửa trước khi gửi khách")
            if base:
                line["scope"] = list(base) + [f"{lab}: +{_k(v)} nghìn đồng" for lab, v in extras]
            else:
                warns.append(f"{it['code']} chưa có đầu việc chuẩn; phụ phí đã cộng vào tổng: " +
                             "; ".join(f"{lab} +{_k(v)} nghìn đồng" for lab, v in extras))
        dsc = _discount(it)
        if dsc:
            line["discount"] = dsc
        return line, None

    # ------------------------------------------------------------------ chính
    def make_quote(self, form, d):
        if form not in FORMS:
            return _hoi([f"Form không hợp lệ: {form}"])
        d = norm_rev(dict(d))
        q = _common(d)
        q["form"] = form
        warns = []
        summary = {}
        approval = {"level": 1, "approver": "Chuyên viên (giá có sẵn, đúng phạm vi chuẩn)",
                    "why": ["giá có sẵn trong bảng giá"]}
        try:
            if form in ("k1", "k2"):
                items = d.get("items") or ([d] if d.get("code") else [])
                if not items or (form == "k1" and len(items) != 1):
                    return _hoi(["Khuôn 1 cần đúng 1 dịch vụ; Khuôn 2 cần từ 1 dịch vụ trở lên."])
                lines = []
                for it in items:
                    line, bad = self._item_line(it, warns)
                    if bad:
                        return _hoi(bad)
                    lines.append(line)
                q["lines"] = lines
                if len(lines) == 1:
                    q["payment_content_service"] = lines[0]["name"]
                summary = quote_lines(self.E, lines)
                approval = self.E.approval(special_service=any(l["code"] in CAP3_CODES for l in lines))
                if any(l.get("discount") for l in lines):
                    warns.append("Có giảm giá: Quy trình không cho chuyên viên tự giảm — cần Trưởng phòng (Cấp 2) hoặc Phó Giám đốc (Cấp 3) duyệt.")
                    if approval["level"] == 1:
                        approval = {"level": 2, "approver": "Trưởng phòng Phát triển", "why": ["có giảm giá"]}
            elif form == "k3_ketoan":
                a = dict(sector=d["sector"], invoices=int(d["invoices"]), revenue_ty=int(d["revenue"]) / 1_000_000_000,
                         employees=_int(d.get("employees")), fdi=bool(d.get("fdi")), xnk=bool(d.get("xnk")),
                         fx=bool(d.get("fx")), related=bool(d.get("related")), incentive=bool(d.get("incentive")),
                         banks=_int(d.get("banks"), 1), warehouses=_int(d.get("warehouses"), 1),
                         inv_bac=_int(d.get("inv_bac"), None), rev_bac=_int(d.get("rev_bac"), None),
                         under_inspection=bool(d.get("under_inspection")),
                         other_unit_periods=bool(d.get("other_unit_periods")))
                r1, r2 = self.E.acct(1, **a), self.E.acct(2, **a)
                if r2.get("needs_confirmation") or r2.get("blocked"):
                    return _hoi(r2.get("needs_confirmation", []) + r2.get("blocked", []))
                q["fees"] = {"g1": r1["monthly_fee"], "g2": r2["monthly_fee"]}
                dd = {g: _discount(d, g) for g in ("g1", "g2") if _discount(d, g)}
                if dd:
                    q["discounts"] = dd
                summary = {"bac": r2["bac"], "bac_hoa_don": r2["bac_hoa_don"], "bac_doanh_thu": r2["bac_doanh_thu"],
                           "chi_tiet_g1": r1["lines"], "chi_tiet_g2": r2["lines"],
                           "phi_nam": {"g1": r1["annual_fee"], "g2": r2["annual_fee"]},
                           **quote_k3_ketoan(self.E, q["fees"], dd)}
                warns += r2["warnings"]
                approval = r2["approval"]
                q["ticks"] = [SECTOR_TICK[a["sector"]]]
                for flag, lab in (("fdi", "Vốn đầu tư nước ngoài"), ("xnk", "Hoạt động xuất nhập khẩu"),
                                  ("fx", "Giao dịch ngoại tệ"), ("related", "Giao dịch"),
                                  ("incentive", "Hưởng ưu đãi")):
                    if a[flag]:
                        q["ticks"].append(lab)
                q["khach_info"] = {**q.get("khach_info", {}), "revenue": str(d["revenue"]), "invoices": str(a["invoices"])}
                q["fills"] = [[r"Số lượng tài khoản ngân hàng: \.+", f"Số lượng tài khoản ngân hàng: {a['banks']}"],
                              [r"Số lượng kho hàng: \.+", f"Số lượng kho hàng: {a['warehouses']}"],
                              [r"Số lượng lao động: \.+", f"Số lượng lao động: {a['employees']}"]]
            elif form == "sosach":
                contract = bool(d.get("contract"))
                mf, months = int(d["monthly_fee"]), _int(d.get("months"), 12)
                lv, tot = {}, {}
                for k in ("1", "2", "3"):
                    r = self.E.sosach(k, mf, months, contract,
                                      pct=float(d["pct3"]) if d.get("pct3") else None,
                                      manual=_int(d.get("manual1"), None),
                                      no_revenue=bool(d.get("no_revenue")))
                    if r.get("blocked"):
                        return _hoi([f"Cấp độ {k}: {m}" for m in r["blocked"]])
                    lv[k], tot[k] = r["fee"], r
                    warns.extend(w for w in r["warnings"] if w not in warns)
                q["sosach_fees"] = lv
                dd = {k: _discount(d, k) for k in ("1", "2", "3") if _discount(d, k)}
                if dd:
                    q["discounts"] = dd
                summary = {"cap_do": {k: {"co_so": tot[k]["basis"], "phi": lv[k]} for k in lv}}
                approval = {"level": 3, "approver": "Phó Giám đốc", "why": ["sổ sách/rà soát/khắc phục"]}
            elif form == "lk":
                dv = d.get("lk_service")
                S = self.pricing["services"]
                if dv not in ("GTH1", "TD09", "KPM1"):
                    return _hoi(["Khuôn 2-LK chỉ dùng cho giải thể (GTH1), đổi địa chỉ khác cơ quan thuế (TD09), khôi phục MST (KPM1)."])
                tier1_code = "1.2" if dv == "TD09" else "1.1"
                phrase = {"GTH1": "giải thể doanh nghiệp", "TD09": "chuyển địa chỉ khác địa bàn quản lý thuế",
                          "KPM1": "khôi phục mã số thuế"}[dv]
                t2 = self.E.thanhtra(_int(d.get("years"), 1), bool(d.get("contract")), bool(d.get("bump")))
                if t2.get("blocked"):
                    return _hoi(t2["blocked"])
                lk = {"service_phrase": phrase, "tier1_keep": [tier1_code],
                      "tier1_amounts": {tier1_code: S[dv]["price"]}, "tier2_amount": t2["fee"],
                      "tier2_basis": f"{_int(d.get('years'), 1)} năm · {'có HĐ' if d.get('contract') else 'vãng lai'}"}
                warns += t2["warnings"]
                if dv == "KPM1":
                    warns.append("Mục 1.1 của khuôn 2-LK có đầu việc của 'giải thể': chuyên viên sửa lại đầu việc cho khôi phục MST.")
                tier3 = d.get("tier3_level")
                if tier3:
                    r3 = self.E.sosach(str(tier3), _int(d.get("monthly_fee")), _int(d.get("months"), 12),
                                       bool(d.get("contract")),
                                       pct=float(d["pct3"]) if d.get("pct3") else None,
                                       manual=_int(d.get("manual1"), None))
                    if r3.get("blocked"):
                        return _hoi(r3["blocked"])
                    lk["tier3_level"], lk["tier3_amount"] = str(tier3), r3["fee"]
                    warns.extend(w for w in r3["warnings"] if w not in warns)
                timing = d.get("timing") or {}
                lk["timing"] = timing
                missing = [k for k in (("1", "2", "3") if tier3 else ("1", "2")) if timing.get(k) not in ("ngay", "phat_sinh")]
                if missing:
                    return _hoi([f"Tầng {k}: chọn 'thực hiện ngay' hay 'phát sinh khi cơ quan thuế tiến hành' (không tự giả định)." for k in missing])
                dd = {k: _discount(d, k) for k in ("1.1", "1.2", "2", "3") if _discount(d, k)}
                if dd:
                    lk["discounts"] = dd
                q["lk"] = lk
                q["payment_content_service"] = phrase
                summary = {"tang1": lk["tier1_amounts"][tier1_code], "tang2": lk["tier2_amount"],
                           "tang3": lk.get("tier3_amount")}
                approval = {"level": 3, "approver": "Phó Giám đốc", "why": ["báo phí liên kết"]}
            elif form == "thanhlap":
                q["rush"] = bool(d.get("rush"))
                if d.get("uudai_sector"):
                    u = self.E.thanhlap_uudai(d["uudai_sector"], int(d["uudai_invoices"]), float(d["uudai_revenue"]),
                                              bool(d.get("commit12")))
                    if u.get("needs_confirmation") or u.get("blocked"):
                        return _hoi(u.get("needs_confirmation", []) + u.get("blocked", []))
                    q.setdefault("uu_dai", []).append(u["text"])
                    warns += u["warnings"]
                P = self.pricing["thanh_lap_packages"]
                summary = {"goi": {k: P[k]["price"] for k in ("CO_BAN", "KHOI_NGHIEP", "DOC_LAP")},
                           "nhanh": P["rush_fee"]}
            else:  # tamngung
                summary = {"tam_ngung": self.pricing["services"]["TNG1"]["price"],
                           "theo_doi_nam": self.pricing["services"]["TNG2"]["price"]}
            if d.get("cap_duyet_so_bo") and approval["level"] > 1:
                q["so_bo"] = {"cap": approval["level"], "nguoi_duyet": approval["approver"]}
        except (QuoteError, KeyError, ValueError) as e:
            return _hoi([f"Thông tin nhập chưa đúng hoặc thiếu: {e}"])
        return {"status": "ok", "quote": q, "summary": summary, "approval": approval, "warnings": warns}

    # ------------------------------------------------------------------ xuất Word
    def export(self, quote, outdir):
        with _EXPORT_LOCK:
            wb.configure(self.pricing)          # thuế, giá in sẵn trong khuôn... theo ĐÚNG bảng giá của phiên bản này
            path, comp, warn = wb.build(json.loads(json.dumps(quote)), outdir)
        return {"file": path, "computed": comp, "warnings": warn}
