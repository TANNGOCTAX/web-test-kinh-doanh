"""Tổng tiền của một báo phí: giảm giá theo hạng mục, thuế GTGT, tổng cộng.

Quy tắc giữ nguyên như skill (build_quote.py):
- Giữ giá gốc; giảm theo % hoặc số tiền (đúng một trong hai); mức giảm không vượt giá gốc.
- Tổng, thuế GTGT và tổng cộng tính trên GIÁ SAU GIẢM.
- Thuế chỉ tính trên phí Tấn Ngọc, không tính trên phí bên thứ ba.
- expected_total lệch thì báo lỗi (QuoteError), không tự sửa.
"""
from decimal import Decimal

from .fee_engine import FeeEngine


class QuoteError(ValueError):
    pass


def need_int(v, where):
    if isinstance(v, bool) or not isinstance(v, int) or v < 0:
        raise QuoteError(f"{where}: cần số nguyên VND không âm, nhận {v!r}")
    return v


def apply_discount(orig, d, where):
    """d = {"pct": 10} hoặc {"amount": 120000}. Trả (giá sau giảm, mức giảm)."""
    if not d:
        return orig, 0
    if ("pct" in d) == ("amount" in d):
        raise QuoteError(f"{where}: discount chỉ nhận đúng một trong 'pct' hoặc 'amount'")
    if "pct" in d:
        pct = d["pct"]
        if isinstance(pct, bool) or not isinstance(pct, (int, float)) or not 0 < pct <= 100:
            raise QuoteError(f"{where}: pct phải trong (0; 100], nhận {pct!r}")
        cut = FeeEngine.rnd(Decimal(orig) * Decimal(str(pct)) / 100)
    else:
        cut = need_int(d["amount"], f"{where}.amount")
    if cut > orig:
        raise QuoteError(f"{where}: mức giảm {cut:,} lớn hơn giá gốc {orig:,}")
    return orig - cut, cut


def quote_lines(engine, lines, expected_subtotal=None):
    """Khuôn 1 / Khuôn 2: lines = [{"name", "amount", "discount"?, "third_party"?}].
    Trả về từng dòng (giá gốc, giảm, giá sau giảm) và tổng, thuế, tổng cộng."""
    if not lines:
        raise QuoteError("lines rỗng")
    out_lines, sub = [], 0
    for i, l in enumerate(lines):
        o = need_int(l.get("amount"), f"lines[{i}].amount")
        fin, cut = apply_discount(o, l.get("discount"), f"lines[{i}].discount")
        out_lines.append({"name": l.get("name", ""), "goc": o, "giam": cut, "sau_giam": fin})
        sub += fin
    if expected_subtotal is not None and expected_subtotal != sub:
        raise QuoteError(f"Tổng phí tự tính {sub:,} ≠ expected_total.subtotal {expected_subtotal:,}")
    vat = engine.vat_of(sub)
    return {"lines": out_lines, "subtotal": sub, "vat": vat, "total": sub + vat}


def quote_k3_ketoan(engine, fees, discounts=None):
    """Khuôn 3 kế toán: so sánh Gói 1 và Gói 2 (phí/tháng). fees = {"g1": VND, "g2": VND}."""
    discounts = discounts or {}
    out = {}
    for g in ("g1", "g2"):
        goc = need_int((fees or {}).get(g), f"fees.{g}")
        fin, cut = apply_discount(goc, discounts.get(g), f"discounts.{g}")
        v = engine.vat_of(fin)
        out[g] = {"fee_goc": goc, "giam": cut, "fee_sau_giam": fin, "vat": v, "total": fin + v}
    return out
