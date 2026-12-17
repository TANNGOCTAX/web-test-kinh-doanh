"""Bộ tính phí Tấn Ngọc (TL.PT.01).

Quy tắc giữ NGUYÊN như skill-bao-gia-tan-ngoc/scripts/calc.py. Khác biệt duy nhất:
bảng giá được truyền vào (class FeeEngine(pricing)) thay vì đọc cứng từ file,
để sau này lấy từ cơ sở dữ liệu và mỗi báo giá giữ đúng giá tại thời điểm lập.
Mọi số tiền là VND, số nguyên. Không có đơn giá nào viết cứng trong file này.
Kết quả có "needs_confirmation" hoặc "blocked" nghĩa là KHÔNG được báo giá tiếp, phải hỏi người dùng.
"""
import json
import os
from decimal import Decimal, ROUND_HALF_UP

DEFAULT_PRICING = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "pricing.json")

LK_CODES = {"TD09", "GTH1", "KPM1", "DH02", "DH03", "DH04", "DH12", "DH13", "DH14"}


def load_pricing(path=DEFAULT_PRICING):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def money(v):
    return f"{v:,}".replace(",", ".")


class FeeEngine:
    def __init__(self, pricing):
        self.D = pricing
        self.VAT = Decimal(str(pricing["meta"]["vat_rate"]))

    # ------------------------------------------------------------ tiện ích
    @staticmethod
    def rnd(x):
        return int(Decimal(x).quantize(Decimal("1"), rounding=ROUND_HALF_UP))

    def vat_of(self, amount):
        return self.rnd(Decimal(amount) * self.VAT)

    # ------------------------------------------------------------ bậc
    @staticmethod
    def tier_of(value, bands, ambiguous, override=None, label=""):
        """Trả về (bậc, cần_xác_nhận). Giá trị trùng mốc -> mơ hồ, không tự chọn."""
        if override:
            return int(override), None
        if value in ambiguous:
            cands = [b for b, lo, hi in bands if (hi is not None and value == hi) or value == lo]
            return None, (f"{label} = {value} trùng mốc giữa hai bậc {sorted(set(cands))} — "
                          f"hỏi chuyên viên/TP PT chọn bậc")
        for b, lo, hi in bands:
            if value >= lo and (hi is None or value < hi):
                return b, None
        return None, f"không xếp được bậc cho {label} = {value}"

    # ------------------------------------------------------------ kế toán hằng tháng (Khuôn 3 kế toán)
    def acct(self, pkg, sector, invoices, revenue_ty, employees, fdi=False, xnk=False, fx=False, related=False,
             incentive=False, banks=1, warehouses=1, inv_bac=None, rev_bac=None, under_inspection=False,
             other_unit_periods=False, transfer_pricing_file=False):
        A = self.D["accounting"]
        out = {"pkg": pkg, "sector": sector,
               "inputs": dict(invoices=invoices, revenue_ty=revenue_ty, employees=employees),
               "needs_confirmation": [], "blocked": [], "warnings": [], "lines": []}
        if under_inspection or other_unit_periods:
            out["blocked"].append("Khách đang bị thanh tra/kiểm tra hoặc có kỳ do đơn vị khác làm: CHƯA báo giá kế toán — "
                                  "rà soát hồ sơ trước, báo phần đó theo Phần D (sổ sách/đồng hành)")
        if transfer_pricing_file:
            out["blocked"].append("Phải lập hồ sơ xác định giá giao dịch liên kết: báo giá riêng")
        if employees > 100:
            out["blocked"].append("Trên 100 lao động: báo giá riêng")
        b_inv, c1 = self.tier_of(invoices, A["invoice_bands"], A["ambiguous_invoice_values"], inv_bac, "số hóa đơn")
        b_rev, c2 = self.tier_of(revenue_ty, A["revenue_bands_ty"], A["ambiguous_revenue_values_ty"], rev_bac,
                                 "doanh thu (tỷ)")
        for c in (c1, c2):
            if c:
                out["needs_confirmation"].append(c)
        if out["needs_confirmation"]:
            return out
        bac = max(b_inv, b_rev)
        out.update(bac_hoa_don=b_inv, bac_doanh_thu=b_rev, bac=bac)
        if pkg == 1:
            base = A["g1"][str(bac)]
            key = "g1"
        else:
            key = sector
            base = A["g2"][sector][str(min(bac, 7))]
        if bac == 8:
            over = max(0, invoices - 2000)
            base = (A["g1"]["8"] if pkg == 1 else base) + over * A["bac8_per_invoice_over_2000"][key]
            out["warnings"].append(A["bac8_note"])
        out["base_fee"] = base
        out["lines"].append([f"Phí theo bậc {bac} ({'Gói 1' if pkg == 1 else 'Gói 2 ' + sector})", base])
        total = base
        lab = 0
        if employees <= 100:
            for lo, hi, v in A["labor_surcharge"]:
                if lo <= employees <= hi:
                    lab = v
            if lab:
                out["lines"].append([f"Phụ phí lao động ({employees} người tham gia BHXH)", lab])
            total += lab
        if fdi:
            v = self.rnd(Decimal(base) * Decimal(str(A["fdi_pct_of_base"])))
            out["lines"].append(["Phụ phí vốn đầu tư nước ngoài (30% phí gốc theo bậc)", v])
            total += v
        for flag, key2, label in ((xnk, "xnk", "Phụ phí xuất nhập khẩu"),
                                  (fx, "fx", "Phụ phí giao dịch ngoại tệ"),
                                  (related, "related_party", "Phụ phí giao dịch với công ty liên kết"),
                                  (incentive, "tax_incentive", "Phụ phí ưu đãi, miễn giảm thuế")):
            if flag:
                out["lines"].append([label, A[key2]])
                total += A[key2]
        if banks > 3:
            v = (banks - 3) * A["bank_account_from_4th_each"]
            out["lines"].append([f"Phụ phí tài khoản ngân hàng từ thứ 4 ({banks - 3} tài khoản)", v])
            total += v
        if warehouses > 1:
            v = (warehouses - 1) * A["warehouse_from_2nd_each"]
            out["lines"].append([f"Phụ phí kho hàng từ thứ 2 ({warehouses - 1} kho)", v])
            total += v
        out["monthly_fee"] = total
        out["vat"] = self.vat_of(total)
        out["monthly_with_vat"] = total + out["vat"]
        out["annual_fee"] = total * A["annual_fee_months"]
        out["approval"] = self.approval(monthly=total, fdi=fdi, xnk=xnk, related=related, incentive=incentive,
                                        inspection=under_inspection, other_unit=other_unit_periods,
                                        over100=employees > 100, blocked=bool(out["blocked"]))
        return out

    # ------------------------------------------------------------ một mã dịch vụ (Khuôn 1, Khuôn 2)
    def item(self, code, people=0, contracts=0, codes=0, variant=None, extra=0):
        S = self.D["services"].get(code)
        if not S:
            return {"code": code, "blocked": [f"Mã {code} không có trong bảng giá — không tự báo, hỏi TP PT"]}
        out = {"code": code, "name": S["name"], "unit": S["unit"], "kind": S["kind"], "khuon": S["khuon"],
               "scope": S.get("scope", []), "note": S.get("note", ""), "lines": [], "blocked": [], "warnings": []}
        if S.get("table") == "bhxh_monthly":
            return self.bhxh_monthly(people)
        if S.get("table") == "settlement_prep":
            out["blocked"].append("QT04 tính theo phí tháng của khách: dùng sosach(level=1, contract=True, ...)")
            return out
        if S["price"] is None:
            out["blocked"].append(S.get("note", "Chưa có giá"))
            return out
        price = S["variants"][variant] if S.get("variants") and variant else S["price"]
        out["lines"].append([S["name"], price])
        total = price
        ex = S.get("extra")
        if ex:
            n = {"people": people, "contracts": contracts, "codes": codes}[ex["param"]]
            over = max(0, n - ex["free"])
            if over:
                v = over * ex["each"]
                out["lines"].append([f"Phụ phí {ex['label']} ({over})", v])
                total += v
        if S.get("manual_extra"):
            lo, hi = S["manual_extra"]
            if extra:
                if not (lo <= extra <= hi):
                    out["warnings"].append(f"Phí phát sinh thêm hồ sơ ngoài khoảng {money(lo)}–{money(hi)} — hỏi TP PT")
                out["lines"].append(["Phát sinh thêm hồ sơ", extra])
                total += extra
            else:
                out["warnings"].append(f"Có thể phát sinh thêm hồ sơ +{money(lo)}–{money(hi)} "
                                       f"(chuyên viên nhập phần phát sinh nếu đã rõ)")
        out["subtotal"] = total
        out["vat"] = self.vat_of(total)
        out["total_with_vat"] = total + out["vat"]
        if S.get("price_from"):
            out["warnings"].append("Đây là mức 'từ' — chưa phải mức chính thức")
        if S.get("uncoded"):
            out["warnings"].append("Dịch vụ có giá nhưng chưa có mã trong TL.PT.03")
        return out

    def bhxh_monthly(self, people):
        T = self.D["bhxh_monthly"]
        if people > 100:
            return {"blocked": [T["over_100"]]}
        for lo, hi, v in T["rows"]:
            if lo <= people <= hi:
                return {"code": "BH02", "name": self.D["services"]["BH02"]["name"], "unit": "tháng", "kind": "TX",
                        "khuon": "2", "lines": [[f"Theo dõi BHXH định kỳ ({people} lao động)", v]], "subtotal": v,
                        "vat": self.vat_of(v), "total_with_vat": v + self.vat_of(v), "scope": [], "blocked": [],
                        "warnings": []}
        return {"blocked": ["Không xếp được số lao động"]}

    # ------------------------------------------------------------ sổ sách (D2)
    def sosach(self, level, monthly_fee, months, contract, pct=None, manual=None, no_revenue=False):
        P = self.D["sosach"]
        out = {"level": level, "customer": "có hợp đồng" if contract else "vãng lai", "warnings": [], "blocked": [],
               "basis": ""}
        level = str(level)
        if level == "1":
            if contract:
                fee = max(monthly_fee * P["level1_contract"]["months"], P["level1_contract"]["min"])
                if no_revenue:
                    fee = 0
                    out["warnings"].append("Năm không phát sinh doanh thu: miễn phí")
                out["basis"] = "1 tháng phí dịch vụ/năm, tối thiểu 2.000.000"
            else:
                lo, hi = P["level1_walkin_range"]
                if manual is None:
                    out["blocked"].append(f"Cấp độ 1 vãng lai: {money(lo)}–{money(hi)}/năm — chuyên viên chọn mức theo hồ sơ")
                    return out
                if not lo <= manual <= hi:
                    out["blocked"].append("Mức nhập ngoài khoảng cho phép — hỏi TP PT")
                    return out
                fee = manual
                out["basis"] = f"Khoảng {money(lo)}–{money(hi)}/năm, chọn theo hồ sơ"
        elif level == "1.1":
            if contract:
                fee = P["level1_1_contract_per_year"] * max(1, months // 12 if months >= 12 else 1)
                out["basis"] = "Dự kiến 2.000.000/năm"
                out["warnings"].append("Số năm tính theo months//12 (tối thiểu 1) — kiểm tra")
            else:
                lo, hi = P["level1_1_walkin_range"]
                if manual is None:
                    out["blocked"].append(f"Rà soát BCTC các năm vãng lai: {money(lo)}–{money(hi)}/năm — chuyên viên chọn mức")
                    return out
                if not lo <= manual <= hi:
                    out["blocked"].append("Mức nhập ngoài khoảng — hỏi TP PT")
                    return out
                fee = manual
                out["basis"] = f"Khoảng {money(lo)}–{money(hi)}/năm, chọn theo hồ sơ"
        elif level == "2":
            fee = self.rnd(Decimal(monthly_fee) * months * Decimal(str(P["level2_pct"])))
            out["basis"] = f"{money(monthly_fee)} × {months} tháng × 60%"
            if not contract:
                years = max(1, -(-months // 12))
                mn = P["level2_walkin_min_per_year"] * years
                if fee < mn:
                    out["warnings"].append(f"Áp mức tối thiểu vãng lai {money(P['level2_walkin_min_per_year'])}/năm × {years} năm")
                    fee = mn
        elif level == "3":
            lo, hi = P["level3_pct_range"]
            if pct is None:
                out["blocked"].append("Cấp độ 3: chuyên viên chọn tỷ lệ 70%–100% theo mức độ phải sửa")
                return out
            if not lo <= pct <= hi:
                out["blocked"].append("Tỷ lệ ngoài 70–100%")
                return out
            fee = self.rnd(Decimal(monthly_fee) * months * Decimal(str(pct)))
            out["basis"] = f"{money(monthly_fee)} × {months} tháng × {int(round(pct * 100))}%"
            if not contract:
                years = max(1, -(-months // 12))
                mn = P["level3_walkin_min_per_year"] * years
                if fee < mn:
                    out["warnings"].append(f"Áp mức tối thiểu vãng lai {money(P['level3_walkin_min_per_year'])}/năm × {years} năm")
                    fee = mn
        else:
            out["blocked"].append("level phải là 1, 1.1, 2 hoặc 3")
            return out
        out.update(fee=fee, vat=self.vat_of(fee), total_with_vat=fee + self.vat_of(fee))
        out["approval"] = 3
        out["warnings"].append("Kỳ không do Tấn Ngọc làm: tầng sổ sách phải bắt đầu bằng cấp độ 2 (rà soát); "
                               "chỉ báo cấp độ 3 sau khi có kết quả rà soát")
        return out

    # ------------------------------------------------------------ thanh tra / giải trình (tầng 2)
    def thanhtra(self, years, contract, bump=False):
        T = self.D["thanhtra"]["years"]
        keys = ["1", "2", "3+"]
        k = "1" if years <= 1 else "2" if years == 2 else "3+"
        out = {"years": years, "customer": "có hợp đồng" if contract else "vãng lai", "blocked": [], "warnings": []}
        if bump:
            i = keys.index(k)
            if i == len(keys) - 1:
                out["blocked"].append("Đã ở bậc cao nhất (3 năm trở lên) mà phải nâng một bậc: báo TP PT")
                return out
            k = keys[i + 1]
            out["warnings"].append("Đã nâng một bậc do yếu tố đặc thù (FDI/liên kết/XNK/ưu đãi, kỳ do đơn vị khác làm, từ hai sắc thuế)")
        who = "contract" if contract else "walkin"
        fee = T[k][who]
        out.update(row=k, code=self.D["thanhtra"]["codes"][who][k], fee=fee, vat=self.vat_of(fee),
                   total_with_vat=fee + self.vat_of(fee), approval=3)
        return out

    def giaitrinh(self, items, contract, bump=False):
        rows = self.D["giaitrinh"]["rows"]
        idx = next(i for i, r in enumerate(rows) if items >= r["min"] and (r["max"] is None or items <= r["max"]))
        out = {"items": items, "customer": "có hợp đồng" if contract else "vãng lai", "blocked": [], "warnings": []}
        if bump:
            if idx == len(rows) - 1:
                out["blocked"].append("Đã ở dòng cao nhất: báo TP PT")
                return out
            idx += 1
            out["warnings"].append("Đã nâng một bậc do yếu tố đặc thù")
        r = rows[idx]
        fee = r["contract" if contract else "walkin"]
        out.update(row=r["label"], fee=fee, vat=self.vat_of(fee), total_with_vat=fee + self.vat_of(fee), approval=3)
        return out

    # ------------------------------------------------------------ ưu đãi sau thành lập
    def thanhlap_uudai(self, sector, invoices, revenue_ty, commit12, inv_bac=None, rev_bac=None):
        A = self.D["accounting"]
        b1, c1 = self.tier_of(invoices, A["invoice_bands"], A["ambiguous_invoice_values"], inv_bac, "số hóa đơn")
        b2, c2 = self.tier_of(revenue_ty, A["revenue_bands_ty"], A["ambiguous_revenue_values_ty"], rev_bac, "doanh thu (tỷ)")
        conf = [c for c in (c1, c2) if c]
        if conf:
            return {"needs_confirmation": conf}
        bac = max(1, b1, b2)
        if bac > 7:
            return {"blocked": ["Bậc 8: tra TL.PT.01 / hỏi TP PT"]}
        if commit12:
            monthly = A["g2"][sector][str(bac)]
            pk = "Gói 2"
        else:
            monthly = A["g1"][str(bac)]
            pk = "Gói 1"
        val = 2 * monthly
        cond = "cam kết ký hợp đồng 12 tháng (ghi thành điều khoản hợp đồng)" if commit12 else "không cam kết"
        return {"bac": bac, "package": pk, "monthly": monthly, "value": val,
                "text": f"Miễn phí 02 tháng {pk} sau thành lập (giá trị {money(val)} đồng), áp dụng khi {cond}",
                "warnings": ["Doanh nghiệp chưa có doanh thu: bậc theo doanh thu dự kiến, tối thiểu bậc 1, rà lại sau 6 tháng. "
                             "Khách dừng trước 12 tháng: hoàn phần chênh lệch ưu đãi."]}

    # ------------------------------------------------------------ cấp duyệt
    @staticmethod
    def approval(monthly=0, fdi=False, xnk=False, related=False, incentive=False, inspection=False, other_unit=False,
                 over100=False, lk=False, blocked=False, special_service=False):
        """Cấp duyệt theo QT.PT 7.3 / HD.PT mục 4. Trả về 1, 2 hoặc 3 và lý do."""
        why = []
        if fdi: why.append("FDI")
        if xnk: why.append("xuất nhập khẩu")
        if related: why.append("giao dịch liên kết")
        if incentive: why.append("ưu đãi thuế")
        if inspection: why.append("đang thanh tra, kiểm tra")
        if other_unit: why.append("kỳ do đơn vị khác làm")
        if over100: why.append("trên 100 lao động")
        if lk: why.append("báo phí liên kết")
        if special_service: why.append("dịch vụ thuộc nhóm Cấp 3")
        if monthly >= 10_000_000: why.append("từ 10 triệu/tháng")
        if blocked: why.append("báo giá riêng")
        if why:
            return {"level": 3, "approver": "Phó Giám đốc", "why": why}
        if monthly:
            return {"level": 2, "approver": "Trưởng phòng Phát triển", "why": ["kế toán – thuế dưới 10 triệu/tháng"]}
        return {"level": 1, "approver": "Chuyên viên (dịch vụ giá có sẵn, đúng phạm vi chuẩn)",
                "why": ["giá có sẵn trong bảng giá"]}

    # ------------------------------------------------------------ chọn khuôn (gợi ý)
    def khuon(self, codes, inspection_notice=False):
        """Gợi ý khuôn. Không chắc: ask=True để hỏi người dùng, KHÔNG tự chọn."""
        S = self.D["services"]
        r = {"codes": codes, "ask": False, "reasons": [], "blocked": []}
        unknown = [c for c in codes if c not in S and not c.startswith(
            ("TL0", "KT", "KK", "KD", "KM", "KS", "DH", "QT0", "PN", "PP", "HD", "HM", "CK"))]
        if unknown:
            r["ask"] = True
            r["reasons"].append(f"Mã chưa có trong bảng giá: {unknown} — không tự báo, hỏi TP PT")
            return r
        if inspection_notice or any(c in LK_CODES for c in codes):
            r["khuon"] = "2LK"
            r["reasons"].append("Dịch vụ dẫn đến quyết toán/kiểm tra/thanh tra → Khuôn 2-LK, Cấp 3")
            return r
        if any(c.startswith("TL0") for c in codes):
            r["khuon"] = "3"
            r["reasons"].append("Thành lập doanh nghiệp, so sánh 3 gói → Khuôn 3 (thành lập), Techcombank")
            if len(codes) > 1:
                r["ask"] = True
                r["reasons"].append("Có thêm dịch vụ khác đi kèm gói thành lập — hỏi cách trình bày")
            return r
        if any(c.startswith(("KT", "KK", "KD", "KM", "KS")) for c in codes):
            r["khuon"] = "3"
            r["reasons"].append("Kế toán – thuế hằng tháng, so sánh Gói 1/Gói 2 → Khuôn 3, tài khoản ACB")
            if len(codes) > 1:
                r["ask"] = True
                r["reasons"].append("Kế toán đi kèm dịch vụ khác — hỏi: tách hai báo phí hay gộp")
            return r
        if any(c in ("KC01", "KC02", "CV01", "CV02") for c in codes):
            r["ask"] = True
            r["reasons"].append("KS/CV: chưa có mẫu riêng và chưa có mức chính thức — hỏi TP PT")
            return r
        if len(codes) == 1:
            r["khuon"] = "1"
            r["reasons"].append("Một dịch vụ, một mức phí → Khuôn 1")
        else:
            r["khuon"] = "2"
            r["reasons"].append("Từ hai dịch vụ trở lên → Khuôn 2")
        return r


def default_engine():
    return FeeEngine(load_pricing())
