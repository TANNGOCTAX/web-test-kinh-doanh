"""Hiển thị file Word (.docx) báo phí thành HTML để xem trước ngay trên web: giữ khuôn gốc (bảng, màu nền, đậm/nghiêng, cỡ chữ, lề, ngắt trang).
Chỉ ĐỌC file, không sửa. Không cần Word hay LibreOffice."""
import base64
import html
import re
import zipfile

from lxml import etree

W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
NS = {"w": W, "r": R, "a": A}
SYM = {"": "•", "": "▪", "": "➢", "": "✓", "": "❖"}


def q(tag):
    p, t = tag.split(":")
    return "{%s}%s" % (NS[p], t)


def _val(el, tag, default=None):
    if el is None:
        return default
    x = el.find(q(tag))
    return x.get(q("w:val")) if x is not None else default


def _px(twips):
    return round(int(twips) / 15, 1)


class Doc:
    def __init__(self, path):
        self.z = zipfile.ZipFile(path)
        self.doc = etree.fromstring(self.z.read("word/document.xml"))
        self.styles = self._styles()
        self.num = self._numbering()
        self.rels = self._rels("word/_rels/document.xml.rels")
        self.count = {}

    def _rels(self, name):
        out = {}
        try:
            for r in etree.fromstring(self.z.read(name)):
                out[r.get("Id")] = r.get("Target")
        except KeyError:
            pass
        return out

    def _styles(self):
        st = {"_def": {"rpr": {}, "ppr": {}}}
        try:
            root = etree.fromstring(self.z.read("word/styles.xml"))
        except KeyError:
            return st
        d = root.find("w:docDefaults/w:rPrDefault/w:rPr", NS)
        st["_def"]["rpr"] = self._rpr(d)
        for s in root.findall("w:style", NS):
            st[s.get(q("w:styleId"))] = {"based": _val(s, "w:basedOn"), "rpr": self._rpr(s.find("w:rPr", NS)), "ppr": self._ppr(s.find("w:pPr", NS)), "type": s.get(q("w:type"))}
        return st

    def _numbering(self):
        out = {"abs": {}, "num": {}}
        try:
            root = etree.fromstring(self.z.read("word/numbering.xml"))
        except KeyError:
            return out
        for a in root.findall("w:abstractNum", NS):
            lv = {}
            for l in a.findall("w:lvl", NS):
                lv[int(l.get(q("w:ilvl")))] = {"fmt": _val(l, "w:numFmt", "bullet"), "txt": _val(l, "w:lvlText", ""), "start": int(_val(l, "w:start", "1")),
                                              "ind": self._ppr(l.find("w:pPr", NS))}
            out["abs"][a.get(q("w:abstractNumId"))] = lv
        for n in root.findall("w:num", NS):
            out["num"][n.get(q("w:numId"))] = _val(n, "w:abstractNumId")
        return out

    # ---- thuộc tính ----
    def _rpr(self, e):
        r = {}
        if e is None:
            return r
        for k in ("b", "i", "strike", "caps"):
            x = e.find(q("w:" + k))
            if x is not None:
                r[k] = x.get(q("w:val")) not in ("0", "false")
        u = e.find(q("w:u"))
        if u is not None:
            r["u"] = u.get(q("w:val")) not in ("none",)
        c = _val(e, "w:color")
        if c and c != "auto":
            r["color"] = c
        sz = _val(e, "w:sz")
        if sz:
            r["sz"] = int(sz) / 2
        f = e.find(q("w:rFonts"))
        if f is not None and f.get(q("w:ascii")):
            r["font"] = f.get(q("w:ascii"))
        h = _val(e, "w:highlight")
        if h:
            r["hl"] = {"yellow": "#ffff00", "green": "#00ff00", "cyan": "#00ffff", "lightGray": "#d3d3d3"}.get(h, "#ffff00")
        s = e.find(q("w:shd"))
        if s is not None and s.get(q("w:fill")) not in (None, "auto"):
            r["bg"] = s.get(q("w:fill"))
        va = _val(e, "w:vertAlign")
        if va:
            r["va"] = va
        return r

    def _ppr(self, e):
        p = {}
        if e is None:
            return p
        jc = _val(e, "w:jc")
        if jc:
            p["jc"] = {"both": "justify", "center": "center", "right": "right", "end": "right", "left": "left", "start": "left"}.get(jc, "left")
        sp = e.find(q("w:spacing"))
        if sp is not None:
            for k in ("before", "after", "line"):
                v = sp.get(q("w:" + k))
                if v is not None:
                    p[k] = int(v)
            p["rule"] = sp.get(q("w:lineRule"), "auto")
        ind = e.find(q("w:ind"))
        if ind is not None:
            for k, a in (("left", "left"), ("start", "left"), ("right", "right"), ("hanging", "hanging"), ("firstLine", "first")):
                v = ind.get(q("w:" + k))
                if v is not None:
                    p[a] = int(v)
        n = e.find(q("w:numPr"))
        if n is not None:
            p["num"] = (_val(n, "w:numId"), int(_val(n, "w:ilvl", "0")))
        if e.find(q("w:pageBreakBefore")) is not None:
            p["pbb"] = True
        sh = e.find(q("w:shd"))
        if sh is not None and sh.get(q("w:fill")) not in (None, "auto"):
            p["bg"] = sh.get(q("w:fill"))
        bd = e.find(q("w:pBdr"))
        if bd is not None:
            p["bd"] = {s.tag.split("}")[1]: s.get(q("w:color")) for s in bd}
        r = e.find(q("w:rPr"))
        if r is not None:
            p["mark"] = self._rpr(r)
        return p

    def style_chain(self, sid, kind):
        out, seen = [], set()
        while sid and sid in self.styles and sid not in seen:
            seen.add(sid)
            out.append(self.styles[sid][kind])
            sid = self.styles[sid]["based"]
        return list(reversed(out))

    def eff_rpr(self, pstyle, rstyle, direct, pmark=None):
        r = dict(self.styles["_def"]["rpr"])
        for s in self.style_chain(pstyle, "rpr") + self.style_chain(rstyle, "rpr"):
            r.update(s)
        r.update(direct)
        return r

    # ---- dựng HTML ----
    def run_html(self, run, pstyle, pmark):
        rp = run.find(q("w:rPr"))
        direct = self._rpr(rp)
        rs = _val(rp, "w:rStyle") if rp is not None else None
        r = self.eff_rpr(pstyle, rs, direct)
        out = []
        for ch in run:
            t = ch.tag
            if t == q("w:t"):
                out.append(html.escape(ch.text or ""))
            elif t == q("w:tab"):
                out.append("<span class='tab'></span>")
            elif t == q("w:br"):
                out.append("" if ch.get(q("w:type")) == "page" else "<br>")
            elif t == q("w:sym"):
                out.append(SYM.get(chr(int(ch.get(q("w:char")), 16)), "•") if ch.get(q("w:char")) else "")
            elif t == q("w:drawing"):
                b = ch.find(".//a:blip", NS)
                if b is not None:
                    out.append(self._img(b.get(q("r:embed")), ch))
        txt = "".join(out)
        if not txt:
            return ""
        st = []
        if r.get("b"):
            st.append("font-weight:700")
        if r.get("i"):
            st.append("font-style:italic")
        dec = []
        if r.get("u"):
            dec.append("underline")
        if r.get("strike"):
            dec.append("line-through")
        if dec:
            st.append("text-decoration:" + " ".join(dec))
        if r.get("color"):
            st.append("color:#" + r["color"])
        if r.get("sz"):
            st.append("font-size:%spt" % r["sz"])
        if r.get("font"):
            st.append("font-family:'%s',serif" % r["font"])
        if r.get("hl"):
            st.append("background:" + r["hl"])
        elif r.get("bg"):
            st.append("background:#" + r["bg"])
        if r.get("caps"):
            st.append("text-transform:uppercase")
        if r.get("va") == "superscript":
            st.append("vertical-align:super;font-size:.75em")
        elif r.get("va") == "subscript":
            st.append("vertical-align:sub;font-size:.75em")
        return "<span style=\"%s\">%s</span>" % (";".join(st), txt) if st else txt

    def _img(self, rid, drawing):
        tgt = self.rels.get(rid)
        if not tgt:
            return ""
        try:
            data = self.z.read("word/" + tgt)
        except KeyError:
            return ""
        ext = tgt.rsplit(".", 1)[-1].lower()
        mime = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif"}.get(ext, "image/png")
        ex = drawing.find(".//{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}extent")
        sz = ""
        if ex is not None:
            sz = " style=\"width:%.0fpx;height:auto\"" % (int(ex.get("cx")) / 9525)
        return "<img src=\"data:%s;base64,%s\"%s alt=\"\">" % (mime, base64.b64encode(data).decode(), sz)

    def para_html(self, p, in_cell=False):
        ppr = p.find(q("w:pPr"))
        pstyle = _val(ppr, "w:pStyle") if ppr is not None else None
        pp = {}
        for s in self.style_chain(pstyle, "ppr"):
            pp.update(s)
        pp.update(self._ppr(ppr))
        st = []
        if pp.get("jc"):
            st.append("text-align:" + pp["jc"])
        st.append("margin-top:%.1fpx" % (pp.get("before", 0) / 15))
        st.append("margin-bottom:%.1fpx" % (pp.get("after", 0) / 15))
        line = pp.get("line")
        if line:
            if pp.get("rule", "auto") == "auto":
                st.append("line-height:%.2f" % (line / 240))
            else:
                st.append("line-height:%.1fpx" % (line / 15))
        left, hang, first = pp.get("left", 0), pp.get("hanging", 0), pp.get("first", 0)
        pad = left
        txtind = -hang if hang else first
        if pad:
            st.append("margin-left:%.1fpx" % (pad / 15))
        if pp.get("right"):
            st.append("margin-right:%.1fpx" % (pp["right"] / 15))
        if txtind:
            st.append("text-indent:%.1fpx" % (txtind / 15))
        if pp.get("bg"):
            st.append("background:#" + pp["bg"])
        prefix = ""
        if pp.get("num") and pp["num"][0] not in (None, "0"):
            prefix = self._num_prefix(pp["num"][0], pp["num"][1])
        body = []
        for ch in p:
            if ch.tag == q("w:r"):
                body.append(self.run_html(ch, pstyle, pp.get("mark")))
            elif ch.tag == q("w:hyperlink"):
                body.extend(self.run_html(r, pstyle, pp.get("mark")) for r in ch.findall(q("w:r")))
        inner = "".join(body)
        # nếu đoạn rỗng: cao bằng một dòng theo cỡ chữ của dấu đoạn
        if not inner.strip() and "<img" not in inner:
            sz = (pp.get("mark") or {}).get("sz") or self.eff_rpr(pstyle, None, {}).get("sz") or 13
            inner = "&nbsp;"
            st.append("font-size:%spt" % sz)
        if prefix:
            inner = "<span class='numpfx'>%s</span>%s" % (html.escape(prefix), inner)
        cls = "p brk" if pp.get("pbb") else "p"
        return "<div class=\"%s\" style=\"%s\">%s</div>" % (cls, ";".join(st), inner)

    def _num_prefix(self, numid, lvl):
        a = self.num["num"].get(numid)
        lv = self.num["abs"].get(a, {}).get(lvl)
        if not lv:
            return "•"
        key = (numid, lvl)
        if lv["fmt"] == "bullet":
            return SYM.get(lv["txt"], lv["txt"] if lv["txt"] in ("-", "o", "•") else "•")
        self.count[key] = self.count.get(key, lv["start"] - 1) + 1
        for k in list(self.count):
            if k[0] == numid and k[1] > lvl:
                del self.count[k]
        n = self.count[key]
        s = {"lowerLetter": chr(96 + ((n - 1) % 26) + 1), "upperLetter": chr(64 + ((n - 1) % 26) + 1), "lowerRoman": _roman(n).lower(), "upperRoman": _roman(n)}.get(lv["fmt"], str(n))
        return re.sub(r"%\d", s, lv["txt"]) or s

    def table_html(self, t):
        tp = t.find(q("w:tblPr"))
        grid = [int(g.get(q("w:w"))) for g in t.findall("w:tblGrid/w:gridCol", NS)]
        tw = _val(tp, "w:tblW") if tp is not None else None
        tblw = t.find("w:tblPr/w:tblW", NS)
        width = int(tblw.get(q("w:w"))) if tblw is not None and tblw.get(q("w:type")) == "dxa" else sum(grid)
        ind = t.find("w:tblPr/w:tblInd", NS)
        mleft = int(ind.get(q("w:w"))) if ind is not None else 0
        tb = {}
        for s in (tp.find(q("w:tblBorders")) if tp is not None and tp.find(q("w:tblBorders")) is not None else []):
            tb[s.tag.split("}")[1]] = self._border(s)
        rows = t.findall(q("w:tr"))
        # tính rowspan cho vMerge
        grid_rows = []
        for tr in rows:
            col, cells = 0, []
            for tc in tr.findall(q("w:tc")):
                pr = tc.find(q("w:tcPr"))
                span = int(_val(pr, "w:gridSpan", "1")) if pr is not None else 1
                vm = pr.find(q("w:vMerge")) if pr is not None else None
                cells.append({"tc": tc, "col": col, "span": span, "vm": None if vm is None else (vm.get(q("w:val")) or "cont"), "rs": 1})
                col += span
            grid_rows.append(cells)
        for ri, cells in enumerate(grid_rows):
            for c in cells:
                if c["vm"] == "restart":
                    for rj in range(ri + 1, len(grid_rows)):
                        m = next((x for x in grid_rows[rj] if x["col"] == c["col"] and x["vm"] == "cont"), None)
                        if not m:
                            break
                        m["skip"] = True
                        c["rs"] += 1
        out = ["<table class=\"wt\" style=\"width:%.1fpx;margin-left:%.1fpx;table-layout:fixed\"><colgroup>%s</colgroup>" % (width / 15, mleft / 15, "".join("<col style=\"width:%.1fpx\">" % (g / 15) for g in grid))]
        for tr, cells in zip(rows, grid_rows):
            hdr = tr.find("w:trPr/w:tblHeader", NS) is not None
            hh = tr.find("w:trPr/w:trHeight", NS)
            rs = " style=\"height:%.1fpx\"" % (int(hh.get(q("w:val"))) / 15) if hh is not None else ""
            out.append("<tr%s%s>" % (rs, " data-h=\"1\"" if hdr else ""))
            for c in cells:
                if c.get("skip"):
                    continue
                tc = c["tc"]
                pr = tc.find(q("w:tcPr"))
                st = []
                if pr is not None:
                    shd = pr.find(q("w:shd"))
                    if shd is not None and shd.get(q("w:fill")) not in (None, "auto"):
                        st.append("background:#" + shd.get(q("w:fill")))
                    bd = pr.find(q("w:tcBorders"))
                    merged = dict(tb)
                    if bd is not None:
                        for s in bd:
                            merged[s.tag.split("}")[1]] = self._border(s)
                    mar = pr.find(q("w:tcMar"))
                    pads = {"top": 2, "left": 5, "bottom": 2, "right": 5}
                    if mar is not None:
                        for s in mar:
                            pads[s.tag.split("}")[1].replace("start", "left").replace("end", "right")] = int(s.get(q("w:w"))) / 15
                    va = _val(pr, "w:vAlign")
                    st.append("vertical-align:" + {"center": "middle", "bottom": "bottom"}.get(va, "top"))
                else:
                    merged, pads = dict(tb), {"top": 2, "left": 5, "bottom": 2, "right": 5}
                for side, css in (("top", "border-top"), ("left", "border-left"), ("bottom", "border-bottom"), ("right", "border-right")):
                    b = merged.get(side) or merged.get({"left": "insideV", "right": "insideV", "top": "insideH", "bottom": "insideH"}[side])
                    st.append("%s:%s" % (css, b or "none"))
                st.append("padding:%.1fpx %.1fpx %.1fpx %.1fpx" % (pads["top"], pads["right"], pads["bottom"], pads["left"]))
                inner = []
                for ch in tc:
                    if ch.tag == q("w:p"):
                        inner.append(self.para_html(ch, True))
                    elif ch.tag == q("w:tbl"):
                        inner.append(self.table_html(ch))
                attrs = ""
                if c["span"] > 1:
                    attrs += " colspan=\"%d\"" % c["span"]
                if c["rs"] > 1:
                    attrs += " rowspan=\"%d\"" % c["rs"]
                out.append("<td%s style=\"%s\">%s</td>" % (attrs, ";".join(st), "".join(inner)))
            out.append("</tr>")
        out.append("</table>")
        return "".join(out)

    @staticmethod
    def _border(s):
        v = s.get(q("w:val"))
        if v in (None, "nil", "none"):
            return "none"
        sz = max(1, int(s.get(q("w:sz"), "4"))) / 8 * 1.333
        col = s.get(q("w:color"), "auto")
        return "%.1fpx %s %s" % (max(sz, 0.8), "double" if v == "double" else "dashed" if v in ("dashed", "dotted") else "solid", "#000" if col == "auto" else "#" + col)

    def footer_html(self):
        try:
            f = etree.fromstring(self.z.read("word/footer1.xml"))
        except KeyError:
            return ""
        out = []
        for p in f.findall(q("w:p")):
            field, inres = "", False
            parts = []
            for r in p.findall(q("w:r")):
                it = r.find(q("w:instrText"))
                fc = r.find(q("w:fldChar"))
                if it is not None:
                    field = (it.text or "").strip().upper()
                    continue
                if fc is not None:
                    t = fc.get(q("w:fldCharType"))
                    inres = t == "separate"
                    if t == "end":
                        field = ""
                    continue
                h = self.run_html(r, None, None)
                if inres and field.startswith("PAGE"):
                    h = re.sub(r">(\d+)<", lambda m: "><i class=\"pgn\">" + m.group(1) + "</i><", h) if "<span" in h else "<i class=\"pgn\">1</i>"
                elif inres and field.startswith("NUMPAGES"):
                    h = re.sub(r">(\d+)<", lambda m: "><i class=\"npg\">" + m.group(1) + "</i><", h) if "<span" in h else "<i class=\"npg\">1</i>"
                parts.append(h)
            pp = self._ppr(p.find(q("w:pPr")))
            out.append("<div class=\"p\" style=\"text-align:%s\">%s</div>" % (pp.get("jc", "left"), "".join(parts)))
        return "".join(out)

    def to_html(self):
        body = self.doc.find(q("w:body"))
        sect = body.find(q("w:sectPr"))
        pw, ph, mar = 11906, 16838, {"top": 1134, "right": 1134, "bottom": 1134, "left": 1134}
        if sect is not None:
            sz = sect.find(q("w:pgSz"))
            if sz is not None:
                pw, ph = int(sz.get(q("w:w"))), int(sz.get(q("w:h")))
            m = sect.find(q("w:pgMar"))
            if m is not None:
                for k in mar:
                    if m.get(q("w:" + k)):
                        mar[k] = int(m.get(q("w:" + k)))
        pages, cur = [], []
        for ch in body:
            if ch.tag == q("w:p"):
                if ch.find("w:pPr/w:pageBreakBefore", NS) is not None and cur:
                    pages.append(cur)
                    cur = []
                cur.append(self.para_html(ch))
                if any(b.get(q("w:type")) == "page" for b in ch.iter(q("w:br"))):
                    pages.append(cur)
                    cur = []
            elif ch.tag == q("w:tbl"):
                cur.append(self.table_html(ch))
        if cur:
            pages.append(cur)
        foot = self.footer_html()
        sheets = []
        for i, pg in enumerate(pages, 1):
            f = foot
            sheets.append("<section class=\"sheet\" style=\"width:%.0fpx;min-height:%.0fpx;padding:%.0fpx %.0fpx %.0fpx %.0fpx\"><div class=\"body\">%s</div><div class=\"foot\" style=\"left:%.0fpx;right:%.0fpx\">%s</div></section>"
                          % (pw / 15, ph / 15, mar["top"] / 15, mar["right"] / 15, mar["bottom"] / 15, mar["left"] / 15, "".join(pg), mar["left"] / 15, mar["right"] / 15, f))
        return "<div class=\"docview\" data-w=\"%.0f\">%s</div>" % (pw / 15, "".join(sheets))


def _roman(n):
    out = ""
    for v, s in ((1000, "M"), (900, "CM"), (500, "D"), (400, "CD"), (100, "C"), (90, "XC"), (50, "L"), (40, "XL"), (10, "X"), (9, "IX"), (5, "V"), (4, "IV"), (1, "I")):
        while n >= v:
            out += s
            n -= v
    return out


def docx_to_html(path):
    return Doc(path).to_html()


DOCVIEW_CSS = """
.docviewbox{background:#d9d9d9;padding:14px;border-radius:6px;overflow:auto}
.docview{display:flex;flex-direction:column;align-items:center;gap:14px}
.docview .sheet{overflow:hidden;background:#fff;box-shadow:0 1px 8px rgba(0,0,0,.35);box-sizing:border-box;font-family:'Times New Roman',Times,serif;font-size:13pt;color:#000;position:relative;transform-origin:top center}
.docview .p{margin:0;word-wrap:break-word;overflow-wrap:anywhere}
.docview .tab{display:inline-block;width:36px}
.docview .numpfx{display:inline-block;min-width:22px}
.docview table.wt{border-collapse:collapse}
.docview table.wt td{font-size:inherit;overflow-wrap:anywhere}
.docview .sheet{position:relative}.docview .foot{position:absolute;bottom:40px}
.docview hr.pgbrk{display:none}
"""
