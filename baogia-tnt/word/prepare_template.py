#!/usr/bin/env python3
"""Tạo templates/template.docx từ TEMPLETE BÁO GIÁ của người dùng: CHỈ đổi màu.
  python prepare_template.py <TEMPLETE.docx> <out.docx>
Bảng màu: xanh (D9E2F3, E7ECF2, 1F3864, 9AA5B1, xanh style) -> vàng logo; vàng nhạt FFF2CC / themeFill accent4 -> vàng đậm hơn;
chữ xanh lá (chú thích 'khác so với khuôn cũ') -> đen. Chữ đỏ (ô chờ điền) giữ nguyên.
Không đổi chữ, bố cục, số liệu."""
import re, shutil, sys, tempfile, os, zipfile

FILL = {"D9E2F3": "F6DB7A", "E7ECF2": "FBF0C4", "FFF2CC": "FBE8A6"}
TEXT = {"1F3864": "7A5C00", "1F4D78": "7A5C00", "2E74B5": "9A7400", "0563C1": "7A5C00",
        "00A651": "000000", "00B050": "000000", "70AD47": "000000"}
BORDER = {"9AA5B1": "C9B26B"}


def recolor(xml):
    xml = re.sub(r'\s+w:themeFill(Tint|Shade)?="[^"]*"', "", xml)           # để w:fill tường minh có hiệu lực
    xml = re.sub(r'\s+w:themeColor="accent6"', "", xml)
    xml = re.sub(r'w:fill="([0-9A-Fa-f]{6})"', lambda m: f'w:fill="{FILL.get(m.group(1).upper(), m.group(1))}"', xml)
    xml = re.sub(r'(<w:color w:val=")([0-9A-Fa-f]{6})(")', lambda m: m.group(1) + TEXT.get(m.group(2).upper(), m.group(2)) + m.group(3), xml)
    xml = re.sub(r'(w:color=")([0-9A-Fa-f]{6})(")', lambda m: m.group(1) + {**TEXT, **BORDER}.get(m.group(2).upper(), m.group(2)) + m.group(3), xml)
    return xml


def main(src, dst):
    zin = zipfile.ZipFile(src)
    with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as zout:
        for it in zin.infolist():
            data = zin.read(it.filename)
            if it.filename in ("word/document.xml", "word/styles.xml", "word/numbering.xml", "word/footer1.xml"):
                data = recolor(data.decode("utf8")).encode("utf8")
            zout.writestr(it, data)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
