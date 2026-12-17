"""Tổng tiền hiển thị trong lịch sử báo giá (một con số để lọc/sắp xếp + một dòng chữ mô tả)."""


def _vnd(n):
    return f"{int(n):,}".replace(",", ".")


def tong_cua(form, r, engine):
    """Trả (tong_tien hoặc None, tong_text). tong_tien là số đã gồm thuế GTGT."""
    s = r["summary"]
    if form in ("k1", "k2"):
        return s["total"], f"{_vnd(s['total'])} đ (đã gồm thuế GTGT)"
    if form == "k3_ketoan":
        return s["g2"]["total"], f"Gói 1: {_vnd(s['g1']['total'])} · Gói 2: {_vnd(s['g2']['total'])} đ/tháng"
    if form == "lk":
        base = s["tang1"] + s["tang2"] + (s["tang3"] or 0)
        tot = base + engine.vat_of(base)
        parts = [f"T1 {_vnd(s['tang1'])}", f"T2 {_vnd(s['tang2'])}", f"T3 {_vnd(s['tang3']) if s['tang3'] else 'chưa chốt'}"]
        return tot, " · ".join(parts) + f" → {_vnd(tot)} đ (đã gồm thuế)"
    if form == "sosach":
        c = s["cap_do"]
        return None, " · ".join(f"Cấp {k}: {_vnd(c[k]['phi'])}" for k in ("1", "2", "3")) + " (chưa thuế)"
    if form == "thanhlap":
        g = s["goi"]
        return None, f"Gói {_vnd(g['CO_BAN'])} / {_vnd(g['KHOI_NGHIEP'])} / {_vnd(g['DOC_LAP'])} (chưa thuế)"
    t = s["tam_ngung"] + engine.vat_of(s["tam_ngung"])
    return t, f"Tạm ngưng {_vnd(t)} đ (đã gồm thuế)"
