"""Cầu nối Node -> bộ báo phí của công ty (app/quote_service.py + word/build_quote.py, giữ NGUYÊN như bản gốc).
  python bridge.py catalog                 -> danh sách khuôn + dịch vụ chọn được (JSON)
  python bridge.py quote  < {form,data}    -> tính phí + cấp duyệt + cảnh báo (JSON)
  python bridge.py export < {form,data}    -> như quote, kèm file Word (base64)
Mọi quy tắc tính phí/biểu mẫu nằm trong bộ của công ty; file này chỉ gọi.
"""
import base64, json, os, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.chdir(HERE)
from app.fee_engine import load_pricing                    # noqa: E402
from app.quote_service import QuoteService, FORMS           # noqa: E402
from app.summary import tong_cua                           # noqa: E402

KHONG_CHON = {"KC01", "KC02", "CV01", "CV02", "GT-CN-DL", "PP10", "QT04", "TNG1", "TNG2", "TD09", "GTH1", "KPM1"}


ACB_SO, ACB_NH = "1990008888", "Thương mại Cổ phần Á Châu (ACB)"


def doi_acb(path):
    """Theo yêu cầu: MỌI tài khoản trên báo phí là ACB (biểu mẫu gốc có khuôn ghi Techcombank 63379). Chỉ sửa bản xuất ra, không sửa biểu mẫu gốc."""
    from docx import Document
    doc = Document(path)

    def paras(parent):
        for p in parent.paragraphs:
            yield p
        for t in getattr(parent, "tables", []):
            for row in t.rows:
                for c in row.cells:
                    yield from paras(c)
    sources = [doc] + [x for sec in doc.sections for x in (sec.header, sec.footer)]
    for src in sources:
        for p in paras(src):
            if "63379" not in p.text and "Techcombank" not in p.text and "Kỹ Thương" not in p.text:
                continue
            for r in p.runs:
                r.text = r.text.replace("63379", ACB_SO).replace("TMCP Kỹ Thương Việt Nam (Techcombank)", ACB_NH).replace("Techcombank", "ACB")
            if "63379" in p.text or "Techcombank" in p.text or "Kỹ Thương" in p.text:   # chữ bị chia nhiều run → gộp vào run đầu
                t = p.text.replace("63379", ACB_SO).replace("TMCP Kỹ Thương Việt Nam (Techcombank)", ACB_NH).replace("Techcombank", "ACB").replace("TMCP Kỹ Thương Việt Nam", ACB_NH)
                for i, r in enumerate(p.runs):
                    r.text = t if i == 0 else ""
    doc.save(path)


def out(o):
    sys.stdout.write(json.dumps(o, ensure_ascii=False))


def main():
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    P = load_pricing(os.path.join(HERE, "data", "pricing.json"))
    if cmd == "catalog":
        sv = []
        for code, s in P["services"].items():
            if code in KHONG_CHON:
                continue
            sv.append({"code": code, "name": s["name"], "price": s.get("price"), "param": (s.get("extra") or {}).get("param", ""),
                       "variants": list((s.get("variants") or {}).keys()), "manual": bool(s.get("manual_extra")), "table": s.get("table", "")})
        return out({"forms": FORMS, "services": sv, "vat": P["meta"]["vat_rate"]})
    req = json.loads(sys.stdin.read() or "{}")
    svc = QuoteService(P)
    r = svc.make_quote(req["form"], req.get("data") or {})
    if r["status"] != "ok":
        return out(r)
    tien, chu = tong_cua(req["form"], r, svc.E)
    r["tong_tien"], r["tong_text"] = tien, chu
    if cmd == "preview":      # xem trước đúng file Word sẽ gửi khách (HTML dựng từ chính file đó)
        from app import docx_html
        with tempfile.TemporaryDirectory() as d:
            e = svc.export(r["quote"], d)
            doi_acb(e["file"])
            return out({"status": "ok", "html": docx_html.docx_to_html(e["file"]), "css": docx_html.DOCVIEW_CSS, "warnings": r.get("warnings", []) + e["warnings"], "tong_text": r["tong_text"], "approval": r["approval"]})
    if cmd == "export":
        with tempfile.TemporaryDirectory() as d:
            e = svc.export(r["quote"], d)
            doi_acb(e["file"])
            r["file_name"] = os.path.basename(e["file"])
            r["file_b64"] = base64.b64encode(open(e["file"], "rb").read()).decode()
            r["export_warnings"] = e["warnings"]
    out(r)


if __name__ == "__main__":
    main()
