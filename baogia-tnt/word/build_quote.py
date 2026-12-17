#!/usr/bin/env python3
"""Dựng báo phí Tấn Ngọc (.docx) TỪ ĐÚNG CÁC FORM trong TEMPLETE BÁO GIÁ của người dùng (đã đổi màu sang vàng, templates/template.docx).
Không viết lại form: lấy nguyên khối form từ template, chỉ điền số liệu + giữ nguyên chữ cố định của form.

  python build_quote.py quote.json [--outdir DIR]

form (trường "form" trong quote.json):
  k1        Khuôn 1  – một dịch vụ, một mức phí
  k2        Khuôn 2  – nhiều dịch vụ trong một báo phí
  k3_ketoan Khuôn 3  – so sánh Gói 1 / Gói 2 (kế toán – thuế hằng tháng)
  lk        Khuôn 2-LK – liên kết 3 tầng (giải thể, chuyển địa chỉ khác địa bàn, quyết toán/kiểm tra/thanh tra)
  sosach    Báo phí dịch vụ sổ sách
  tamngung  Báo phí dịch vụ tạm ngưng
  thanhlap  Báo phí dịch vụ thành lập doanh nghiệp
Quy ước: số báo phí, ngày phát hành, số ngày thực hiện: để nguyên ô trống của form nếu quote.json không có. Tổng tiền luôn tính lại,
lệch expected_total thì dừng (exit 2). Đơn vị trong form: ngàn đồng; quote.json dùng VND nguyên.
"""
import argparse, copy, datetime, json, os, re, sys
from decimal import Decimal, ROUND_HALF_UP
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

HERE = os.path.dirname(os.path.abspath(__file__))
TEMPLATE = os.path.join(HERE, "template.docx")
with open(os.path.join(HERE, "..", "data", "pricing.json"), encoding="utf-8") as f:
    D = json.load(f)
CO = D["company"]
with open(os.path.join(HERE, "..", "data", "scope.json"), encoding="utf-8") as _f:
    SCOPE = json.load(_f)
VAT = Decimal(str(D["meta"]["vat_rate"]))
VAT_PCT = f"{int(VAT * 100)}%"
VALID_DAYS = D["meta"]["quote_validity_days"]

# Chỉ số phần tử body trong TEMPLETE gốc (đã kiểm tra bằng scripts/inspect_template.py)
HEADER = [11, 12]            # bảng đầu trang công ty + dòng trống (Khuôn 1)
SIGN = [33, 34]              # dòng trống + bảng chữ ký (Khuôn 1)
FORMS = {
    "k1": HEADER + list(range(13, 35)),
    "k2": [38, 39] + list(range(40, 61)),
    "k3_ketoan": [63, 64] + list(range(65, 87)) + SIGN,
    "lk": HEADER + list(range(92, 132)),
    "sosach": HEADER + list(range(142, 170)) + SIGN,
    "tamngung": HEADER + list(range(171, 203)) + list(range(207, 217)) + SIGN,
    "thanhlap": HEADER + list(range(218, 246)) + SIGN,
}
W = qn


class QuoteError(Exception):
    pass


# ------------------------------------------------------------------ số
def rnd(x):
    return int(Decimal(x).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def vat_of(a):
    return rnd(Decimal(a) * VAT)


def fmt_k(v):
    if v is None:
        return "…"
    if v % 1000 == 0:
        return f"{v // 1000:,}".replace(",", ".")
    return f"{v / 1000:,.1f}".replace(",", "§").replace(".", ",").replace("§", ".")


def need_int(v, where):
    if not isinstance(v, int) or isinstance(v, bool) or v < 0:
        raise QuoteError(f"{where}: cần số nguyên VND ≥ 0, nhận {v!r}")
    return v


# ------------------------------------------------------------------ lxml helpers
def txt(e):
    return "".join(t.text or "" for t in e.iter(W("w:t")))


def paras(root):
    return list(root.iter(W("w:p")))


def runs_with_text(p):
    return [r for r in p.findall(W("w:r")) if r.find(W("w:t")) is not None]


def run_text(r):
    return "".join(t.text or "" for t in r.findall(W("w:t")))


def set_run(r, text):
    ts = r.findall(W("w:t"))
    for t in ts[1:]:
        r.remove(t)
    for tab in r.findall(W("w:tab")):
        r.remove(tab)
    t = ts[0]
    t.text = text
    t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")


def plain(r):
    rpr = r.find(W("w:rPr"))
    if rpr is not None:
        c = rpr.find(W("w:color"))
        if c is not None and (c.get(W("w:val")) or "").upper() in ("FF0000", "C00000"):
            rpr.remove(c)


def rep(p, pattern, new, count=1, keep_color=False):
    """Thay (regex) trong một đoạn, giữ định dạng run đầu tiên bị đụng. Trả về True nếu có thay."""
    rs = runs_with_text(p)
    if not rs:
        return False
    texts = [run_text(r) for r in rs]
    full = "".join(texts)
    m = re.search(pattern, full)
    if not m:
        return False
    done = 0
    while m and done < count:
        s, e = m.span()
        pos, first = 0, True
        for i, r in enumerate(rs):
            a, b = pos, pos + len(texts[i])
            pos = b
            if b <= s or a >= e:
                continue
            ls, le = max(s, a) - a, min(e, b) - a
            old = texts[i]
            texts[i] = old[:ls] + (new if first else "") + old[le:]
            if first and not keep_color:
                plain(r)
            first = False
        full = "".join(texts)
        done += 1
        m = re.search(pattern, full) if done < count else None
    for r, t in zip(rs, texts):
        set_run(r, t)
    return True


def rep_all(root, pattern, new, count=1, keep_color=False):
    n = 0
    for p in paras(root):
        if rep(p, pattern, new, count, keep_color):
            n += 1
    return n


def rpr_of(p):
    ppr = p.find(W("w:pPr"))
    if ppr is not None and ppr.find(W("w:rPr")) is not None:
        return copy.deepcopy(ppr.find(W("w:rPr")))
    return None


def set_para_text(p, text):
    rs = runs_with_text(p)
    if rs:
        set_run(rs[0], text)
        for r in rs[1:]:
            p.remove(r)
    else:
        r = OxmlElement("w:r")
        rp = rpr_of(p)
        if rp is not None:
            r.append(rp)
        t = OxmlElement("w:t"); t.text = text
        t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
        r.append(t); p.append(r)


def tcs(tr):
    return tr.findall(W("w:tc"))


def trs(tbl):
    return tbl.findall(W("w:tr"))


def set_cell(tc, text, bold=None):
    ps = tc.findall(W("w:p"))
    for p in ps[1:]:
        tc.remove(p)
    set_para_text(ps[0], text)
    if bold is not None:
        r = runs_with_text(ps[0])[0]
        rpr = r.find(W("w:rPr"))
        if rpr is None:
            rpr = OxmlElement("w:rPr"); r.insert(0, rpr)
        for tag in ("w:b", "w:bCs"):
            e = rpr.find(W(tag))
            if bold and e is None:
                rpr.insert(0, OxmlElement(tag))
            if not bold and e is not None:
                rpr.remove(e)
    plain(runs_with_text(ps[0])[0])


def add_para_after(p, text, bold=False):
    np_ = copy.deepcopy(p)
    for r in np_.findall(W("w:r")):
        np_.remove(r)
    p.addnext(np_)
    set_para_text(np_, text)
    r = runs_with_text(np_)[0]
    rpr = r.find(W("w:rPr"))
    if rpr is None:
        rpr = OxmlElement("w:rPr"); r.insert(0, rpr)
    for tag in ("w:b", "w:bCs", "w:i", "w:iCs"):
        e = rpr.find(W(tag))
        if e is not None:
            rpr.remove(e)
    if bold:
        rpr.insert(0, OxmlElement("w:b"))
    plain(r)
    return np_


def find_tbl(root, first_cells):
    for tbl in root.iter(W("w:tbl")):
        r0 = trs(tbl)[0]
        if [txt(c).strip() for c in tcs(r0)][: len(first_cells)] == first_cells:
            return tbl
    return None


def tbls(root):
    return list(root.iter(W("w:tbl")))


def drop(e):
    e.getparent().remove(e)


SECTOR_LABELS = {"DV": "Dịch vụ", "TM": "Thương mại", "SX": "Sản xuất, xây dựng"}
BOOKKEEPER_LABELS = {"tan_ngoc": "Tấn Ngọc", "tu_lam": "Quý khách tự làm", "don_vi_khac": "Đơn vị khác"}
MST_LABELS = {"hoat_dong": "Đang hoạt động", "tam_ngung": "Tạm ngừng", "chua_hoan_tat": "Chưa hoàn tất thủ tục về thuế", "bi_khoa": "Bị khóa mã số thuế"}


def tick(root, label, warn, exact=False):
    """☐ <label> -> ☒ <label>. label so khớp phần đầu của chữ ngay sau ô (exact: phải khớp cả chữ)."""
    for p in paras(root):
        rs = runs_with_text(p)
        for i, r in enumerate(rs):
            rt = run_text(r).strip()
            if rt.startswith("☐") and len(rt) > 1:            # ô tick và chữ nằm chung một đoạn chữ
                rest = rt[1:].strip()
                if (rest == label) if exact else rest.startswith(label):
                    set_run(r, run_text(r).replace("☐", "☒", 1))
                    return True
                continue
            if rt == "☐":
                after = "".join(run_text(x) for x in rs[i + 1:i + 8]).strip()
                if (after == label) if exact else after.startswith(label):
                    set_run(r, "☒")
                    return True
    warn.append(f"Không tìm thấy ô tick '{label}' trong form")
    return False


# ------------------------------------------------------------------ dựng tài liệu
def assemble(form):
    doc = Document(TEMPLATE)
    body = doc.element.body
    kids = list(body)
    sect = kids[-1]
    picked = [copy.deepcopy(kids[i]) for i in FORMS[form]]
    for k in kids[:-1]:
        body.remove(k)
    for e in picked:
        sect.addprevious(e)
    restart_numbering(doc)
    return doc


def restart_numbering(doc):
    """Đánh số mục 1,2,3… lại từ đầu trong từng báo phí (template đánh số liên tục qua các khuôn)."""
    numbering = doc.part.numbering_part.element
    used = {}
    for p in paras(doc.element.body):
        ppr = p.find(W("w:pPr"))
        npr = ppr.find(W("w:numPr")) if ppr is not None else None
        if npr is None or npr.find(W("w:numId")) is None:
            continue
        nid = npr.find(W("w:numId")).get(W("w:val"))
        used.setdefault(nid, []).append(npr)
    for nid, nprs in used.items():
        src = [n for n in numbering.findall(W("w:num")) if n.get(W("w:numId")) == nid]
        if not src:
            continue
        new_id = str(max(int(n.get(W("w:numId"))) for n in numbering.findall(W("w:num"))) + 1)
        new = copy.deepcopy(src[0]); new.set(W("w:numId"), new_id)
        for ov in new.findall(W("w:lvlOverride")):
            new.remove(ov)
        ov = OxmlElement("w:lvlOverride"); ov.set(W("w:ilvl"), "0")
        so = OxmlElement("w:startOverride"); so.set(W("w:val"), "1"); ov.append(so); new.append(ov)
        numbering.append(new)
        for npr in nprs:
            npr.find(W("w:numId")).set(W("w:val"), new_id)


# ------------------------------------------------------------------ phần điền chung
def d2s(iso):
    d = datetime.date.fromisoformat(iso)
    return d, f"{d.day:02d}/{d.month:02d}/{d.year}"


def fill_common(doc, q, warn):
    root = doc.element.body
    # --- đầu trang công ty
    rep_all(root, r"info@tanngoctax\.com", CO["email"], count=2, keep_color=True)
    if q.get("so_bao_phi"):
        rep_all(root, r"mm\.dd_STT – BP\.TN", q["so_bao_phi"])
    exp = None
    if q.get("ngay_phat_hanh"):
        d, s = d2s(q["ngay_phat_hanh"])
        exp = d + datetime.timedelta(days=VALID_DAYS)
        rep_all(root, r"Ngày phát hành: …/…/2026", f"Ngày phát hành: {s}")
        _, es = d2s(exp.isoformat())
        rep_all(root, r"Hiệu lực đến: …/…/2026 \(\+20 ngày\)", f"Hiệu lực đến: {es}")
        rep_all(root, r"đến hết ngày …/…/2026", f"đến hết ngày {es}")
    # --- khách hàng
    c = q.get("customer", {})
    for p in paras(root):
        t = "".join(run_text(r) for r in runs_with_text(p))
        if t.startswith("Kính gửi:"):
            if c.get("name"):
                if not rep(p, r"CÔNG TY\s*$", c["name"].upper() if c["name"].upper().startswith("CÔNG TY") else "CÔNG TY " + c["name"].upper()):
                    append_value(p, "Kính gửi:", c["name"].upper())
        elif t.startswith("MST:") and "0313820258" not in t and c.get("mst"):
            append_value(p, "MST:", c["mst"])
        elif t.startswith("Người liên hệ:") and c.get("contact"):
            append_value(p, "Người liên hệ:", c["contact"])
        elif t.startswith("Điện thoại:") and "……" not in t and c.get("phone"):
            append_value(p, "Điện thoại:", c["phone"])
    # --- tiêu đề chính: luôn là "BÁO PHÍ DỊCH VỤ" (không kèm tên dịch vụ)
    for p in paras(root):
        t = "".join(run_text(r) for r in runs_with_text(p)).strip()
        if t.startswith("BÁO PHÍ DỊCH VỤ"):
            set_para_text(p, "BÁO PHÍ DỊCH VỤ")
            break
    # --- bảng chữ ký: chừa chỗ rộng để ký
    for t in tbls(root):
        first = txt(tcs(trs(t)[0])[0]).strip()
        if first.startswith("Người phụ trách") or first.startswith("Chuyên viên phụ trách"):
            row = trs(t)[1]
            trpr = row.find(W("w:trPr"))
            if trpr is None:
                trpr = OxmlElement("w:trPr"); row.insert(0, trpr)
            for h in trpr.findall(W("w:trHeight")):
                trpr.remove(h)
            h = OxmlElement("w:trHeight"); h.set(W("w:val"), "1700"); h.set(W("w:hRule"), "atLeast"); trpr.append(h)
    # --- thời gian thực hiện
    tg = q.get("thoi_gian_thuc_hien")
    if tg:
        tg = str(tg)
        rep_all(root, r"Thời gian thực hiện: … ngày", f"Thời gian thực hiện: {tg} ngày")
        rep_all(root, r"Thời gian thực hiện …… ngày", f"Thời gian thực hiện {tg} ngày")
        rep_all(root, r"Thời gian thực hiện tầng 1: …… ngày", f"Thời gian thực hiện tầng 1: {tg} ngày")
        rep_all(root, r"^…… ngày làm việc", f"{tg} ngày làm việc")
    if q.get("thoi_gian_hoan_thien_tang3"):
        rep_all(root, r"\(tầng 3\): …… ngày", f"(tầng 3): {q['thoi_gian_hoan_thien_tang3']} ngày")
    # --- thông tin căn cứ tính phí từ phiếu tiếp nhận (mục 1): chỗ nào form không có thì bỏ qua, không báo lỗi
    ki = q.get("khach_info") or {}
    quiet = []
    if ki.get("sector") and not any(t in SECTOR_LABELS.values() for t in q.get("ticks", [])):
        tick(root, SECTOR_LABELS.get(ki["sector"], "~"), quiet)
    if ki.get("revenue"):
        try:
            rv = f"{int(ki['revenue']):,}".replace(",", ".")
        except ValueError:
            rv = str(ki["revenue"])
        rep_all(root, r"Doanh thu: [….]+", f"Doanh thu: {rv} đồng")
    if ki.get("invoices"):
        rep_all(root, r"Số lượng hoá đơn: [….]+", f"Số lượng hoá đơn: {ki['invoices']}")
    if ki.get("no_revenue"):
        tick(root, "Không phát sinh doanh thu", quiet)
    if ki.get("years"):
        rep_all(root, r"Từ …/… đến …/…: … năm", f"Từ …/… đến …/…: {ki['years']} năm")
    if ki.get("bookkeeper") in BOOKKEEPER_LABELS:
        tick(root, BOOKKEEPER_LABELS[ki["bookkeeper"]], quiet)
    if ki.get("contract"):
        tick(root, "Có, số Hợp đồng", quiet)
        if ki.get("contract_no"):
            rep_all(root, r"Có, số Hợp đồng: [….]+", f"Có, số Hợp đồng: {ki['contract_no']}")
    if ki.get("mst_status") in MST_LABELS:
        tick(root, MST_LABELS[ki["mst_status"]], quiet)
    # --- ô tick và điền thêm theo từ khoá
    for lb in q.get("ticks", []):
        tick(root, lb, warn)
    for pat, val in q.get("fills", []):
        if not rep_all(root, pat, val):
            warn.append(f"Không tìm thấy mẫu cần điền: {pat}")
    # --- tên khách + dịch vụ trong dòng 'Nội dung chuyển khoản'
    if c.get("name"):
        svc = q.get("payment_content_service") or q.get("title") or {"sosach": "sổ sách", "lk": "dịch vụ", "tamngung": "tạm ngưng", "thanhlap": "thành lập doanh nghiệp"}.get(q["form"], "dịch vụ")
        rep_all(root, r"\[Tên khách hàng\] thanh toan \[tên dịch vụ\]", f"{no_accent(c['name'])} thanh toan {no_accent(svc).lower()}")
    # --- người phụ trách
    nv = q.get("nguoi_phu_trach", {})
    if nv.get("name"):
        rep_all(root, r"^……………………………$", nv["name"])
        rep_all(root, r"Họ và tên: ", "Họ và tên: " + nv["name"])
    if nv.get("phone"):
        rep_all(root, r"Điện thoại: ……………………", f"Điện thoại: {nv['phone']}")
        rep_all(root, r"SĐT: ", "SĐT: " + nv["phone"])
    # --- bản sơ bộ
    sb = q.get("so_bo")
    if sb:
        first = root[0]
        p = OxmlElement("w:p")
        r = OxmlElement("w:r"); rp = OxmlElement("w:rPr")
        for tag in ("w:b",):
            rp.append(OxmlElement(tag))
        col = OxmlElement("w:color"); col.set(W("w:val"), "C00000"); rp.append(col)
        sz = OxmlElement("w:sz"); sz.set(W("w:val"), "20"); rp.append(sz)
        r.append(rp)
        t = OxmlElement("w:t")
        t.text = f"BẢN SƠ BỘ — CHỜ DUYỆT CẤP {sb.get('cap', '')}{' (' + sb['nguoi_duyet'] + ')' if sb.get('nguoi_duyet') else ''}. Xóa dòng này trước khi gửi khách."
        r.append(t); p.append(r); first.addprevious(p)
    # --- ưu đãi
    if q.get("uu_dai") and q["form"] in ("k1", "k2", "k3_ketoan", "lk", "sosach"):
        anchor = None
        for p in paras(root):
            if re.match(r"^(Phí dịch vụ không bao gồm|PHÍ DỊCH VỤ KHÔNG BAO GỒM)", txt(p).strip(), re.I):
                anchor = p; break
        if anchor is not None:
            def mk(text, bold):
                n = copy.deepcopy(anchor)
                ppr = n.find(W("w:pPr"))
                if ppr is not None:
                    for tag in ("w:numPr", "w:keepNext"):
                        e = ppr.find(W(tag))
                        if e is not None:
                            ppr.remove(e)
                set_para_text(n, text)
                rp = runs_with_text(n)[0].find(W("w:rPr"))
                if rp is not None:
                    for tag in ("w:b", "w:bCs", "w:caps"):
                        e = rp.find(W(tag))
                        if e is not None:
                            rp.remove(e)
                    if bold:
                        rp.insert(0, OxmlElement("w:b"))
                anchor.addprevious(n)
            mk("Ưu đãi:", True)
            for it in q["uu_dai"]:
                mk("— " + it, False)
    # --- bảng "Phí dịch vụ không bao gồm" (k1, k2)
    if q["form"] in ("k1", "k2"):
        fix_exclusions(root, q)


def append_value(p, label, value):
    rs = runs_with_text(p)
    for r in rs:
        if run_text(r).strip().startswith(label.rstrip(":")):
            idx = rs.index(r)
            for x in rs[idx + 1:]:
                p.remove(x)
            set_run(r, run_text(r).rstrip() + " ")
            n = copy.deepcopy(r)
            p.append(n)
            set_run(n, value)
            return
    raise QuoteError(f"Không gắn được giá trị vào '{label}'")


def no_accent(s):
    import unicodedata
    s = s.replace("đ", "d").replace("Đ", "D")
    return "".join(c for c in unicodedata.normalize("NFD", s) if unicodedata.category(c) != "Mn")


def fix_exclusions(root, q):
    tbl = None
    for t in tbls(root):
        rows = trs(t)
        if len(rows) > 2 and txt(tcs(rows[1])[1]).startswith("Lệ phí nhà nước"):
            tbl = t; break
    if tbl is None:
        return
    rows = trs(tbl)
    drop_nums = set(q.get("drop_exclusions", []))
    extra = q.get("exclusions_extra", [])
    last = rows[-1]  # dòng '…'
    for ex in extra:
        n = copy.deepcopy(last)
        last.addprevious(n)
        set_cell(tcs(n)[1], ex)
    drop(last)
    rows = trs(tbl)
    keep, k = [], 0
    for i, tr in enumerate(rows[1:], 1):
        if i in drop_nums:
            drop(tr)
        else:
            k += 1
            set_cell(tcs(tr)[0], str(k))



# ------------------------------------------------------------------ giảm giá
def apply_discount(orig, d, where):
    """d = {"pct": 10} hoặc {"amount": 120000}. Trả (giá sau giảm, nhãn giảm)."""
    if not d:
        return orig, None
    if ("pct" in d) == ("amount" in d):
        raise QuoteError(f"{where}: discount chỉ nhận đúng một trong 'pct' hoặc 'amount'")
    if "pct" in d:
        pct = d["pct"]
        if not isinstance(pct, (int, float)) or not 0 < pct <= 100:
            raise QuoteError(f"{where}: pct phải trong (0; 100], nhận {pct!r}")
        cut = rnd(Decimal(orig) * Decimal(str(pct)) / 100)
        label = f"Giảm {str(pct).rstrip('0').rstrip('.') if isinstance(pct, float) else pct}% (− {fmt_k(cut)})"
    else:
        cut = need_int(d["amount"], f"{where}.amount")
        label = f"Giảm {fmt_k(cut)}"
    if cut > orig:
        raise QuoteError(f"{where}: mức giảm {cut:,} lớn hơn giá gốc {orig:,}")
    return orig - cut, label


def clone_line(p, text, bold=False, strike=False, italic=False):
    n = copy.deepcopy(p)
    rs = runs_with_text(n)
    set_run(rs[0], text)
    for r in rs[1:]:
        n.remove(r)
    rpr = rs[0].find(W("w:rPr"))
    if rpr is None:
        rpr = OxmlElement("w:rPr"); rs[0].insert(0, rpr)
    for tag in ("w:b", "w:bCs", "w:i", "w:iCs", "w:strike"):
        e = rpr.find(W(tag))
        if e is not None:
            rpr.remove(e)
    for flag, tags in ((bold, ("w:b", "w:bCs")), (italic, ("w:i", "w:iCs")), (strike, ("w:strike",))):
        if flag:
            for tag in reversed(tags):
                rpr.insert(0, OxmlElement(tag))
    return n


def price_cell(tc, orig, final, label, suffix=""):
    """Không giảm: ghi giá gốc. Có giảm: giá gốc gạch ngang, dòng 'Giảm …', rồi giá sau giảm in đậm."""
    if label is None:
        set_cell(tc, fmt_k(orig) + suffix)
        return
    set_cell(tc, fmt_k(orig) + suffix)
    p = tc.findall(W("w:p"))[0]
    r = runs_with_text(p)[0]
    rpr = r.find(W("w:rPr"))
    if rpr is None:
        rpr = OxmlElement("w:rPr"); r.insert(0, rpr)
    for tag in ("w:b", "w:bCs"):
        e = rpr.find(W(tag))
        if e is not None:
            rpr.remove(e)
    rpr.insert(0, OxmlElement("w:strike"))
    p2 = clone_line(p, label, italic=True)
    p3 = clone_line(p, fmt_k(final) + suffix, bold=True)
    p.addnext(p2); p2.addnext(p3)


# ------------------------------------------------------------------ các form
def fee_table(root, q, k, warn):
    tbl = find_tbl(root, ["STT", "Nội dung công việc", "Phí dịch vụ"])
    rows = trs(tbl)
    lines = q["lines"]
    if not lines:
        raise QuoteError("lines rỗng")
    tmpl = rows[1]
    tail = rows[-2:]
    amounts, labels = [], []
    for i, l in enumerate(lines):
        o = need_int(l.get("amount"), f"lines[{i}].amount")
        fin, lab = apply_discount(o, l.get("discount"), f"lines[{i}].discount")
        l["_final"], l["_label"] = fin, lab
        amounts.append(fin)
    sub = sum(amounts)
    chk = q.get("expected_total", {}).get("subtotal")
    if chk is not None and chk != sub:
        raise QuoteError(f"Tổng phí tự tính {sub:,} ≠ expected_total.subtotal {chk:,}")
    for r in rows[1:-2]:
        if r is not tmpl:
            drop(r)
    prev = tmpl
    pristine = copy.deepcopy(tmpl)
    for i, l in enumerate(lines):
        if not l.get("scope"):
            sc = SCOPE.get(l.get("code", ""))
            if sc:
                l["scope"] = sc["items"]
                if sc["status"] != "sourced":
                    warn.append(f"Đầu việc của {l['code']} là bản nháp theo mẫu khuôn Tạm ngưng — Trưởng phòng duyệt/sửa trước khi gửi khách")
            else:
                warn.append(f"Dòng '{l['name']}' chưa có đầu việc chuẩn trong skill — cần người dùng cung cấp danh sách đầu việc (scope) để ghi dưới tên dịch vụ")
        tr = tmpl if i == 0 else copy.deepcopy(pristine)
        if i:
            prev.addnext(tr)
        c = tcs(tr)
        set_cell(c[0], str(i + 1))
        set_cell(c[1], l["name"])
        for s in l.get("scope", []):
            p0 = c[1].findall(W("w:p"))[-1]
            add_para_after(p0, "- " + s)
        price_cell(c[2], l["amount"], l["_final"], l["_label"])
        prev = tr
    v = vat_of(sub)
    set_cell(tcs(tail[0])[-1], fmt_k(v))
    rep(tcs(tail[0])[0].find(W("w:p")), r"Thuế GTGT \d+%", f"Thuế GTGT {VAT_PCT}", keep_color=True)
    set_cell(tcs(tail[1])[-1], fmt_k(sub + v))
    return {"subtotal": sub, "vat": v, "total": sub + v}


def build_k12(q, doc, warn):
    root = doc.element.body
    comp = fee_table(root, q, q["form"], warn)
    tp = q.get("third_party_lines") or []
    if tp:
        warn.append("third_party_lines không có chỗ trong Khuôn 1/2 — phí bên thứ ba đã nằm ở mục 'Phí dịch vụ không bao gồm' (khách trả thẳng nhà cung cấp); nêu giá trong lời nhắn cho chuyên viên")
    return comp


def build_k3(q, doc, warn):
    root = doc.element.body
    f = q.get("fees") or {}
    for g in ("g1", "g2"):
        need_int(f.get(g), f"fees.{g}")
    tbl = find_tbl(root, ["Tiêu chí", "GÓI 1 - KÊ KHAI THUẾ", "GÓI 2 - KẾ TOÁN & THUẾ"])
    r1 = tcs(trs(tbl)[1])
    dd = q.get("discounts") or {}
    out = {}
    for i, g in enumerate(("g1", "g2"), 1):
        fin, lab = apply_discount(f[g], dd.get(g), f"discounts.{g}")
        price_cell(r1[i], f[g], fin, lab, suffix="/tháng")
        out[g] = {"fee_goc": f[g], "fee_sau_giam": fin, "vat": vat_of(fin), "total": fin + vat_of(fin)}
    return out


def build_static(q, doc, warn):
    """Tạm ngưng, thành lập: giá đã có sẵn trong form → kiểm tra lại số học của form."""
    root = doc.element.body
    comp = {}
    if q["form"] == "tamngung":
        t = find_tbl(root, ["STT", "Nội dung công việc", "Phí dịch vụ"])
        a, v, s = [int(re.sub(r"\D", "", txt(tcs(r)[-1]))) * 1000 for r in trs(t)[1:4]]
        if a + vat_of(a) != s or v != vat_of(a):
            raise QuoteError("Form tạm ngưng: số học trong form không khớp — kiểm tra lại giá")
        comp["tam_ngung"] = {"fee": a, "vat": v, "total": s}
        t2 = find_tbl(root, ["Nội dung", "Phí dịch vụ"])
        a2 = int(re.sub(r"\D", "", txt(tcs(trs(t2)[1])[-1]).split("/")[0])) * 1000
        v2 = int(re.sub(r"\D", "", txt(tcs(trs(t2)[2])[-1]))) * 1000
        s2 = int(re.sub(r"\D", "", txt(tcs(trs(t2)[3])[-1]))) * 1000
        if a2 + vat_of(a2) != s2 or v2 != vat_of(a2):
            raise QuoteError("Form tạm ngưng: bảng theo dõi hồ sơ không khớp số học")
        comp["theo_doi_nam"] = {"fee": a2, "vat": v2, "total": s2}
    else:  # thành lập
        t = [x for x in tbls(root) if txt(tcs(trs(x)[0])[0]).startswith("Nội dung việc làm")][0]
        fees = [int(re.sub(r"\D", "", txt(c))) * 1000 for c in tcs(trs(t)[1])[1:]]
        comp["goi"] = {n: {"fee": x, "vat": vat_of(x), "total": x + vat_of(x)} for n, x in zip(("co_ban", "khoi_nghiep", "doc_lap"), fees)}
        exp = [D["thanh_lap_packages"][k]["price"] for k in ("CO_BAN", "KHOI_NGHIEP", "DOC_LAP")]
        if fees != exp:
            raise QuoteError(f"Giá gói thành lập trong form {fees} ≠ bảng giá {exp} — dừng để chuyên viên kiểm tra")
        note = [x for x in tbls(root) if txt(tcs(trs(x)[0])[0]).startswith("Dịch vụ nhanh")][0]
        rows = trs(note)
        if q.get("uu_dai"):
            set_cell(tcs(rows[2])[1], "; ".join(q["uu_dai"]))
        else:
            drop(rows[2])
        if q.get("rush"):
            set_cell(tcs(rows[1])[1], "05 – 07 ngày làm việc kể từ khi nhận đủ hồ sơ hợp lệ (dịch vụ nhanh, + " + fmt_k(D["thanh_lap_packages"]["rush_fee"]) + " chưa gồm thuế GTGT).")
            comp["rush_fee"] = D["thanh_lap_packages"]["rush_fee"]
        elif q.get("thoi_gian_thuc_hien"):
            set_cell(tcs(rows[1])[1], f"{q['thoi_gian_thuc_hien']} ngày làm việc kể từ khi nhận đủ hồ sơ hợp lệ.")
    return comp


def tier3_and_totals_sosach(q, doc, warn):
    root = doc.element.body
    lv = q.get("sosach_fees") or {}
    for k in ("1", "2", "3"):
        need_int(lv.get(k), f"sosach_fees.{k}")
    t = find_tbl(root, ["Cấp độ", "Nội dung công việc", "Căn cứ tính", "Phí dịch vụ"])
    dd = q.get("discounts") or {}
    orig, labs = dict(lv), {}
    lv = dict(lv)
    for k in ("1", "2", "3"):
        lv[k], labs[k] = apply_discount(orig[k], dd.get(k), f"discounts.{k}")
    for i, k in enumerate(("1", "2", "3"), 1):
        price_cell(tcs(trs(t)[i])[-1], orig[k], lv[k], labs[k])
    for j, (lb, row_i) in enumerate((("Phí dịch vụ", 1), ("Thuế GTGT 8%", 2), ("Tổng giá trị thanh toán", 3))):
        pass
    t2 = find_tbl(root, ["Khoản", "Chuẩn hóa", "Rà soát", "Hoàn thiện"])
    rows = trs(t2)
    comp = {}
    for ci, k in enumerate(("1", "2", "3"), 1):
        f = lv[k]; v = vat_of(f)
        set_cell(tcs(rows[1])[ci], fmt_k(f)); set_cell(tcs(rows[2])[ci], fmt_k(v)); set_cell(tcs(rows[3])[ci], fmt_k(f + v))
        comp[k] = {"fee": f, "vat": v, "total": f + v}
    t3 = find_tbl(root, ["Số tiền", "Chuẩn hóa", "Rà soát", "Hoàn thiện"])
    rows = trs(t3)
    for ci, k in enumerate(("1", "2", "3"), 1):
        tot = comp[k]["total"]
        h = tot // 2
        set_cell(tcs(rows[1])[ci], fmt_k(h)); set_cell(tcs(rows[2])[ci], fmt_k(tot - h))
    warn.append("Bảng thanh toán sổ sách: mỗi đợt = 50% 'Tổng giá trị thanh toán' (đã gồm thuế GTGT) của từng cấp độ — chuyên viên xác nhận cách chia")
    return comp


def build_lk(q, doc, warn):
    root = doc.element.body
    lk = q.get("lk") or {}
    # nhãn dịch vụ thay cho cụm 'a/b/c' của form chung
    ph = lk.get("service_phrase")
    if ph:
        rep_all(root, r"giải thể doanh nghiệp/chuyển địa chỉ khác địa bàn quản lý/đề nghị quyết toán thuế", ph, count=3)
        rep_all(root, r"GIẢI THỂ DOANH NGHIỆP/CHUYỂN ĐỊA CHỈ KHÁC ĐỊA BÀN QUẢN LÝ/ĐỀ NGHỊ QUYẾT TOÁN THUẾ", ph.upper(), count=3)
    if lk.get("tier1_label"):
        rep_all(root, r"Tầng 1 - Thủ tục giải thể", f"Tầng 1 - {lk['tier1_label']}", count=3)
        rep_all(root, r"Thủ tục giải thể", lk["tier1_label"], count=3)
    # --- tầng 1
    t1 = find_tbl(root, ["STT", "Nội dung công việc", "Phí dịch vụ"])
    rows = trs(t1)
    keep = lk.get("tier1_keep", ["1.1"])
    amts = lk.get("tier1_amounts", {})
    s1 = 0
    for tr in rows[1:-1]:
        code = txt(tcs(tr)[0]).strip()
        if code in keep:
            a = need_int(amts.get(code), f"lk.tier1_amounts[{code}]")
            fin, lab = apply_discount(a, (lk.get("discounts") or {}).get(code), f"lk.discounts[{code}]")
            price_cell(tcs(tr)[-1], a, fin, lab); s1 += fin
        else:
            drop(tr)
    set_cell(tcs(trs(t1)[-1])[-1], fmt_k(s1))
    # --- tầng 2
    t2 = find_tbl(root, ["STT", "Nội dung công việc", "Căn cứ tính", "Phí dịch vụ"])
    s2_goc = need_int(lk.get("tier2_amount"), "lk.tier2_amount")
    s2, lab2 = apply_discount(s2_goc, (lk.get("discounts") or {}).get("2"), "lk.discounts[2]")
    price_cell(tcs(trs(t2)[1])[-1], s2_goc, s2, lab2); set_cell(tcs(trs(t2)[2])[-1], fmt_k(s2))
    if lk.get("tier2_basis"):
        set_cell(tcs(trs(t2)[1])[2], lk["tier2_basis"])
    # --- tầng 3
    t3 = find_tbl(root, ["Cấp độ", "Nội dung công việc", "Căn cứ tính", "Phí dịch vụ"])
    lvl = lk.get("tier3_level")
    s3 = None
    if lvl:
        s3_goc = need_int(lk.get("tier3_amount"), "lk.tier3_amount")
        s3, lab3 = apply_discount(s3_goc, (lk.get("discounts") or {}).get("3"), "lk.discounts[3]")
        for tr in trs(t3)[1:]:
            if txt(tcs(tr)[0]).strip() == str(lvl):
                price_cell(tcs(tr)[-1], s3_goc, s3, lab3)
            else:
                drop(tr)
    else:
        warn.append("Tầng 3 chưa chốt cấp độ: để trống '…' ở bảng tầng 3 và các bảng tổng hợp, chuyên viên điền sau khi xem doanh thu, giá vốn")
    timing = lk.get("timing") or {}
    for k in ("1", "2"):
        if timing.get(k) not in ("ngay", "phat_sinh"):
            raise QuoteError(f"lk.timing[{k}] phải là 'ngay' hoặc 'phat_sinh' (hỏi chuyên viên) — không tự giả định")
    if s3 is not None and timing.get("3") not in ("ngay", "phat_sinh"):
        raise QuoteError("lk.timing['3'] phải là 'ngay' hoặc 'phat_sinh'")
    # --- tổng hợp
    th = find_tbl(root, ["Khoản", "Thực hiện ngay", "Dự kiến phát sinh", "Cộng"])
    rows = trs(th)
    tier = {"1": s1, "2": s2, "3": s3}
    col_ngay = col_ps = 0
    for i, k in enumerate(("1", "2", "3"), 1):
        a = tier[k]
        if a is None:
            continue
        n = a if timing[k] == "ngay" else 0
        p_ = a if timing[k] == "phat_sinh" else 0
        col_ngay += n; col_ps += p_
        set_cell(tcs(rows[i])[1], fmt_k(n) if n else "—"); set_cell(tcs(rows[i])[2], fmt_k(p_) if p_ else "—"); set_cell(tcs(rows[i])[3], fmt_k(a))
    if s3 is None:
        for c in tcs(rows[3])[1:]:
            set_cell(c, "…")
    cong = col_ngay + col_ps
    vals = [(col_ngay, vat_of(col_ngay)), (col_ps, vat_of(col_ps)), (cong, vat_of(cong))]
    for ci, (a, v) in enumerate(vals, 1):
        set_cell(tcs(rows[4])[ci], fmt_k(a) if s3 is not None else fmt_k(a) + " (chưa gồm tầng 3)")
        set_cell(tcs(rows[5])[ci], fmt_k(v)); set_cell(tcs(rows[6])[ci], fmt_k(a + v))
    chk = q.get("expected_total", {})
    for key, val in (("ngay", col_ngay), ("phat_sinh", col_ps)):
        if chk.get(key) is not None and chk[key] != val:
            raise QuoteError(f"Tổng '{key}' tự tính {val:,} ≠ expected_total {chk[key]:,}")
    # --- thanh toán 50/50
    pay = find_tbl(root, ["Số tiền", "Tầng 1", "Tầng 2", "Tầng 3", "Tổng giá trịTHỰC HIỆN NGAY"])
    rows = trs(pay)
    d1_ngay = d2_ngay = 0
    for ci, k in enumerate(("1", "2", "3"), 1):
        a = tier[k]
        if a is None:
            continue
        tot = a + vat_of(a)
        h = tot // 2
        set_cell(tcs(rows[1])[ci], fmt_k(h)); set_cell(tcs(rows[2])[ci], fmt_k(tot - h))
        if timing[k] == "ngay":
            d1_ngay += h; d2_ngay += tot - h
    cells1, cells2 = tcs(rows[1]), tcs(rows[2])
    set_cell(cells1[4], fmt_k(d1_ngay)); set_cell(cells2[4], fmt_k(d2_ngay))
    set_cell(tcs(rows[3])[-1], fmt_k(d1_ngay + d2_ngay))
    warn.append("Bảng thanh toán 2-LK: mỗi ô = 50% giá trị tầng đã gồm thuế GTGT; cột 'Thực hiện ngay' cộng các tầng có timing = ngay — chuyên viên xác nhận cách chia")
    return {"tang1": s1, "tang2": s2, "tang3": s3, "thuc_hien_ngay": col_ngay, "du_kien_phat_sinh": col_ps,
            "vat_ngay": vat_of(col_ngay), "tong_thanh_toan_ngay": col_ngay + vat_of(col_ngay),
            "vat_phat_sinh": vat_of(col_ps), "tong_thanh_toan_phat_sinh": col_ps + vat_of(col_ps)}


# ------------------------------------------------------------------ bảng giá theo phiên bản (thêm cho web)
def configure(pricing):
    """Đặt bảng giá dùng để dựng Word (thuế, thông tin công ty, giá in sẵn trong khuôn). Gọi trước build()."""
    global D, CO, VAT, VAT_PCT, VALID_DAYS
    D = pricing
    CO = D["company"]
    VAT = Decimal(str(D["meta"]["vat_rate"]))
    VAT_PCT = f"{(VAT * 100).normalize():f}%"
    VALID_DAYS = D["meta"]["quote_validity_days"]


def _money(v):
    return f"{int(v):,}".replace(",", ".")


def _pct(x):
    return f"{(Decimal(str(x)) * 100).normalize():f}"


def apply_prices(doc, form):
    """Khuôn Word có vài con số in sẵn (thuế, giá tạm ngưng, giá 3 gói thành lập, mức tối thiểu sổ sách…).
    Ghi đè bằng đúng bảng giá của phiên bản đang dùng. Nếu số trong bảng giá vẫn như khuôn gốc thì không đổi gì."""
    root = doc.element.body
    S, P = D["services"], D["sosach"]
    if VAT_PCT != "8%":                                  # thuế suất in sẵn trong khuôn
        for old, new in (("VAT 8%", f"VAT {VAT_PCT}"), ("VAT (8%)", f"VAT ({VAT_PCT})"), ("GTGT 8%", f"GTGT {VAT_PCT}")):
            rep_all(root, re.escape(old), new, count=3, keep_color=True)
    if form == "tamngung":
        t = find_tbl(root, ["STT", "Nội dung công việc", "Phí dịch vụ"])
        a = S["TNG1"]["price"]
        for row, val in zip(trs(t)[1:4], (a, vat_of(a), a + vat_of(a))):
            set_cell(tcs(row)[-1], fmt_k(val))
        t2 = find_tbl(root, ["Nội dung", "Phí dịch vụ"])
        b = S["TNG2"]["price"]
        rows = trs(t2)
        set_cell(tcs(rows[1])[-1], fmt_k(b) + "/năm")
        set_cell(tcs(rows[2])[-1], fmt_k(vat_of(b)))
        set_cell(tcs(rows[3])[-1], fmt_k(b + vat_of(b)))
        rep_all(root, re.escape("2.000.000đ/năm"), _money(b) + "đ/năm", keep_color=True)
    elif form == "thanhlap":
        t = [x for x in tbls(root) if txt(tcs(trs(x)[0])[0]).startswith("Nội dung việc làm")][0]
        pk = D["thanh_lap_packages"]
        for c, key in zip(tcs(trs(t)[1])[1:], ("CO_BAN", "KHOI_NGHIEP", "DOC_LAP")):
            set_cell(c, fmt_k(pk[key]["price"]), bold=True)
        rep_all(root, re.escape("+ 2.000"), "+ " + fmt_k(pk["rush_fee"]), keep_color=True)
    if form in ("k3_ketoan", "sosach", "lk"):            # mức tối thiểu, tỷ lệ in sẵn
        rep_all(root, re.escape("tối thiểu 2.000.000/năm"), f"tối thiểu {_money(D['accounting']['settlement_prep_min_per_year'])}/năm", keep_color=True)
        rep_all(root, re.escape("tối thiểu 2.000 ·"), f"tối thiểu {fmt_k(P['level1_contract']['min'])} ·", keep_color=True)
        lo, hi = P["level1_walkin_range"]
        rep_all(root, re.escape("5 – 10 triệu đồng/năm"), f"{lo / 1e6:g} – {hi / 1e6:g} triệu đồng/năm", keep_color=True)
        rep_all(root, re.escape("vãng lai tối thiểu 15.000/năm"), f"vãng lai tối thiểu {fmt_k(P['level2_walkin_min_per_year'])}/năm", count=2, keep_color=True)
        rep_all(root, re.escape("vãng lai tối thiểu 20.000/năm"), f"vãng lai tối thiểu {fmt_k(P['level3_walkin_min_per_year'])}/năm", count=2, keep_color=True)
        rep_all(root, re.escape("× 60%"), f"× {_pct(P['level2_pct'])}%", count=2, keep_color=True)
        l3a, l3b = P["level3_pct_range"]
        rep_all(root, re.escape("× 70 – 100%"), f"× {_pct(l3a)} – {_pct(l3b)}%", count=2, keep_color=True)


# ------------------------------------------------------------------ main
def safe(s):
    return re.sub(r'[\\/:*?"<>|]+', "-", s).strip()


def _strip_para_ids(doc):
    """Khuôn gốc được nhân dòng nên có w14:paraId trùng nhau. Các id này không bắt buộc → bỏ hết (chỉ trên các phần đã có sẵn, không tạo thêm header/footer)."""
    W14 = "http://schemas.microsoft.com/office/word/2010/wordml"
    roots = [doc.element]
    for part in doc.part.package.iter_parts():
        if str(part.partname).startswith(("/word/footer", "/word/header")) and hasattr(part, "element"):
            roots.append(part.element)
    for root in roots:
        for el in root.iter():
            for a in ("{%s}paraId" % W14, "{%s}textId" % W14):
                if a in el.attrib:
                    del el.attrib[a]


def build(q, outdir="."):
    form = q["form"]
    if form not in FORMS:
        raise QuoteError(f"form phải là một trong {list(FORMS)}")
    doc = assemble(form)
    apply_prices(doc, form)
    warn = []
    q.setdefault("form", form)
    if form in ("k1", "k2"):
        comp = build_k12(q, doc, warn)
    elif form == "k3_ketoan":
        comp = build_k3(q, doc, warn)
    elif form == "lk":
        comp = build_lk(q, doc, warn)
    elif form == "sosach":
        comp = tier3_and_totals_sosach(q, doc, warn)
    else:
        comp = build_static(q, doc, warn)
    if form in ("tamngung", "thanhlap") and (q.get("discounts") or any(l.get("discount") for l in q.get("lines", []))):
        warn.append("Form Tạm ngưng/Thành lập có giá cố định trong form — chưa hỗ trợ gạch giá/giảm giá; dùng mục 'Ưu đãi' (uu_dai) hoặc báo người dùng")
    fill_common(doc, q, warn)
    so = q.get("so_bao_phi") or "Chưa có số"
    name = q.get("customer", {}).get("name") or "Khách hàng"
    os.makedirs(outdir, exist_ok=True)
    path = os.path.join(outdir, f"{safe(so)} - {safe(name)}.docx")
    _strip_para_ids(doc)
    doc.save(path)
    return path, comp, warn


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("quote_json"); ap.add_argument("--outdir", default=".")
    a = ap.parse_args()
    with open(a.quote_json, encoding="utf-8") as fh:
        q = json.load(fh)
    try:
        p, comp, warn = build(q, a.outdir)
    except QuoteError as e:
        print("LỖI:", e, file=sys.stderr); sys.exit(2)
    print(json.dumps({"file": p, "computed": comp, "warnings": warn}, ensure_ascii=False, indent=2))
