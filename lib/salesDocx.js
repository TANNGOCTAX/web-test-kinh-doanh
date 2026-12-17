// Dựng file báo giá Word theo mẫu <tiền tố>.MB03 (tiền tố = THUONG_HIEU.tienToBieuMau) — chép NGUYÊN bố cục + bảng màu từ bản chạy thử đã được
// Giám đốc duyệt (app-src.html, buildDocumentXml). Dựng OOXML từ khung rỗng rồi nén bằng PizZip →
// file chỉ 7–9 KB (dựng bằng cách sao chép file mẫu từng phình 2,4 MB vì mang theo ảnh thừa).
//
// Hai bẫy đã làm hỏng file thật (Word báo "file hỏng", 2 bản gửi Giám đốc không mở được):
//   1. Mỗi ô bảng BẮT BUỘC có ít nhất một <w:p> — cellPara luôn sinh ít nhất 1 đoạn.
//   2. Thứ tự thẻ con trong <w:pPr>: pBdr → tabs → spacing → ind → jc. Sai thứ tự là file hỏng.
//
// Báo giá KHÔNG có ô ký tên/đóng dấu — yêu cầu rõ của Giám đốc (việc ký nằm ở bước hợp đồng).
//
// Cập nhật 2026-09-11 theo mẫu sửa của Giám đốc (mẫu MB03 bản sửa): bỏ ngắt trang, thêm mục
// 1.4 phạm vi BHXH – HCNS, bảng báo giá chỉ in dòng phí tháng (bỏ diễn giải trong ngoặc, dòng BCTC
// năm và đoạn "Căn cứ xác định phí"), đổi khung ghi chú. Engine vẫn tính đủ BCTC/căn cứ để nhân viên
// xem trên app — chỉ file gửi khách là không in.
//
// Tên công ty, slogan, mã biểu mẫu, hotline/email/website và đoạn giới thiệu công ty đọc từ
// lib/thuongHieu.js — đổi công ty thì sửa file đó, không sửa ở đây.
import PizZip from 'pizzip'
import { SECTORS, REVENUE_TIERS, HCNS_PER_HEAD, EXTRA_SERVICES, MISA_PACKAGES, MISA_YEAR, vnd, money } from './salesPricing.js'
import { lineTotal, totalsFromItems } from './salesItems.js'
import { THUONG_HIEU } from './thuongHieu.js'
import { LOGO_PNG_BASE64, LOGO_RONG_EMU, LOGO_CAO_EMU } from './logoNhung.js'

const PL = THUONG_HIEU.phapLy || {}
const BG = THUONG_HIEU.baoGia || {}
const TEN = BG.tenGoi || PL.tenNgan || THUONG_HIEU.ten     // tên gọi trong câu chữ báo giá ("Công ty thực hiện…"; đặt THUONG_HIEU.baoGia.tenGoi nếu muốn tên khác, vd "TEST")
const TEN_HOA = TEN.toUpperCase()
const HOTLINE_BG = BG.hotline || PL.hotline               // dòng liên hệ cuối báo giá
const DT_CHAN = BG.dtChanTrang || PL.hotline              // chân trang
const TEN_DAY_DU = PL.tenDayDu || TEN                     // dòng tiêu đề banner + header trang
const SLOGAN = THUONG_HIEU.slogan || ''                   // để trống thì không in dòng slogan
const TIEN_TO = THUONG_HIEU.tienToBieuMau ? THUONG_HIEU.tienToBieuMau + '.' : ''
const MA_BG = TIEN_TO + 'MB03'                            // mã biểu mẫu báo giá, vd QB.MB03
const MA_KS = TIEN_TO + 'MB01'                            // mã biểu mẫu phiếu khảo sát, vd QB.MB01
const GIOI_THIEU = (BG.gioiThieu || []).filter(t => String(t || '').trim())

const FNT = 'Arial', SZB = 21, SZP = 22
// Bảng màu xanh dương theo logo Công ty (tên khoá giữ từ bản gốc: navy = nền dải tiêu đề, gold = màu nhấn).
const C = {
  navy: '131F5E', bar: '1B36A8', bar2: '3F63F2', h2: '1B36A8', h3: '2948C8',
  gold: '3F63F2', goldsoft: 'C5D1FA', wash: 'EEF2FE', line: 'D0D9F8',
  ink: '1A1A2E', mute: '555555', boxbg: 'EAEFFD',
}

function x(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') }
function run(t, sz, col, b, i) {
  let r = '<w:r><w:rPr><w:rFonts w:ascii="' + FNT + '" w:hAnsi="' + FNT + '" w:cs="' + FNT + '"/>'
  if (b) r += '<w:b/><w:bCs/>'
  if (i) r += '<w:i/><w:iCs/>'
  if (col) r += '<w:color w:val="' + col + '"/>'
  r += '<w:sz w:val="' + sz + '"/><w:szCs w:val="' + sz + '"/></w:rPr><w:t xml:space="preserve">' + x(t) + '</w:t></w:r>'
  return r
}
// **đậm** trong chuỗi
function runs(s, sz, col, b0, i0) {
  const chunks = String(s == null ? '' : s).split('**')
  let out = '', bold = !!b0
  chunks.forEach((c, idx) => { if (c.length) out += run(c, sz, col, bold, i0); if (idx < chunks.length - 1) bold = !bold })
  return out || run('', sz, col, b0, i0)
}
function para(txt, sz, col, b, i, al, ind, spb, spa, bdr) {
  let p = '<w:p><w:pPr>'
  if (bdr) p += '<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="3" w:color="' + bdr + '"/></w:pBdr>'
  p += '<w:spacing w:before="' + spb + '" w:after="' + spa + '" w:line="252" w:lineRule="auto"/>'
  if (ind) p += '<w:ind w:left="' + ind + '" w:hanging="227"/>'
  if (al) p += '<w:jc w:val="' + al + '"/>'
  p += '</w:pPr>' + runs(txt, sz, col, b, i) + '</w:p>'
  return p
}
function cellPara(txt, sz, col, b, al, i) {
  const lines = String(txt == null ? '' : txt).split('<br>')
  if (!lines.length) lines.push('')
  return lines.map(l =>
    '<w:p><w:pPr><w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/>' +
    (al ? '<w:jc w:val="' + al + '"/>' : '') + '</w:pPr>' + runs(l, sz, col, b, i) + '</w:p>'
  ).join('')
}
function tblOpen(widths) {
  let o = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>'
  ;['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].forEach(s => {
    o += '<w:' + s + ' w:val="single" w:sz="4" w:space="0" w:color="' + C.line + '"/>'
  })
  o += '</w:tblBorders><w:tblCellMar><w:top w:w="70" w:type="dxa"/><w:left w:w="110" w:type="dxa"/>' +
    '<w:bottom w:w="70" w:type="dxa"/><w:right w:w="110" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'
  widths.forEach(w => { o += '<w:gridCol w:w="' + w + '"/>' })
  return o + '</w:tblGrid>'
}
function tblRow(widths, cells, opt) {
  opt = opt || {}
  let o = '<w:tr><w:trPr>' + (opt.header ? '<w:tblHeader/>' : '') + '</w:trPr>'
  cells.forEach((c, k) => {
    let al = ''
    if (k > 0 && /^[0-9.,%\-\s đ/]+$/.test(String(c))) al = 'center'
    if (opt.header) al = (k === 0 ? '' : 'center')
    if (opt.left) al = ''               // bảng thông tin (MST, số tài khoản…) căn trái dù là số
    o += '<w:tc><w:tcPr><w:tcW w:w="' + widths[k] + '" w:type="dxa"/>' +
      (opt.fill ? '<w:shd w:val="clear" w:color="auto" w:fill="' + opt.fill + '"/>' : '') +
      '<w:vAlign w:val="center"/></w:tcPr>' +
      cellPara(c, SZB, opt.color || C.ink, !!opt.bold, al, false) + '</w:tc>'
  })
  return o + '</w:tr>'
}
function tblClose() { return '</w:tbl><w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="auto"/></w:pPr></w:p>' }
function oneCell(txt, fill, color, sz, bold, al, border) {
  let o = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>'
  ;['top', 'left', 'bottom', 'right'].forEach(s => {
    o += border ? '<w:' + s + ' w:val="single" w:sz="8" w:space="0" w:color="' + border + '"/>'
      : '<w:' + s + ' w:val="none" w:sz="0" w:space="0" w:color="auto"/>'
  })
  o += '</w:tblBorders><w:tblCellMar><w:top w:w="90" w:type="dxa"/><w:left w:w="160" w:type="dxa"/>' +
    '<w:bottom w:w="90" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    '<w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/>' +
    '<w:shd w:val="clear" w:color="auto" w:fill="' + fill + '"/></w:tcPr>' +
    cellPara(txt, sz, color, bold, al, false) + '</w:tc></w:tr></w:tbl>' +
    '<w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="auto"/></w:pPr></w:p>'
  return o
}
// Ảnh logo trong thân văn bản (quan hệ rIdLogo ở document.xml.rels — dongGoi luôn nạp sẵn). rong × cao: kích thước in, đơn vị EMU.
function anhLogo(rong, cao) {
  return '<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="' + rong + '" cy="' + cao + '"/>' +
    '<wp:docPr id="1" name="Logo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr>' +
    '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
    '<pic:nvPicPr><pic:cNvPr id="0" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr>' +
    '<pic:blipFill><a:blip r:embed="rIdLogo"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>' +
    '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="' + rong + '" cy="' + cao + '"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>' +
    '</pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'
}
// Dải tiêu đề: tên (a) + dòng phụ (b, có thì in). coLogo: thêm ô trắng bên trái chứa logo công ty.
function banner(a, b, coLogo) {
  if (coLogo) {
    // Ô logo rộng vừa logo (635 EMU = 1 twip) + lề ô 120 mỗi bên + 20 dự phòng
    const WL = Math.ceil(LOGO_RONG_EMU / 635) + 260, WR = 9360 - WL
    const o = '<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>' +
      '<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:bottom w:val="single" w:sz="18" w:space="0" w:color="' + C.gold + '"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '<w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
      '</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="100" w:type="dxa"/><w:left w:w="120" w:type="dxa"/>' +
      '<w:bottom w:w="100" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
      '<w:tblGrid><w:gridCol w:w="' + WL + '"/><w:gridCol w:w="' + WR + '"/></w:tblGrid><w:tr>' +
      '<w:tc><w:tcPr><w:tcW w:w="' + WL + '" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="FFFFFF"/><w:vAlign w:val="center"/></w:tcPr>' +
      '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + anhLogo(LOGO_RONG_EMU, LOGO_CAO_EMU) + '</w:p></w:tc>' +
      '<w:tc><w:tcPr><w:tcW w:w="' + WR + '" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + C.navy + '"/><w:vAlign w:val="center"/></w:tcPr>' +
      '<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(a, 26, 'FFFFFF', 1, 0) + '</w:p>' +
      (b ? '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(b, 22, C.goldsoft, 0, 1) + '</w:p>' : '') +
      '</w:tc></w:tr></w:tbl>'
    return o + '<w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="auto"/></w:pPr></w:p>'
  }
  let o = '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' +
    '<w:top w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:left w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
    '<w:bottom w:val="single" w:sz="18" w:space="0" w:color="' + C.gold + '"/><w:right w:val="none" w:sz="0" w:space="0" w:color="auto"/>' +
    '</w:tblBorders><w:tblCellMar><w:top w:w="180" w:type="dxa"/><w:left w:w="120" w:type="dxa"/>' +
    '<w:bottom w:w="180" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tblCellMar></w:tblPr>' +
    '<w:tblGrid><w:gridCol w:w="9360"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="9360" w:type="dxa"/>' +
    '<w:shd w:val="clear" w:color="auto" w:fill="' + C.navy + '"/></w:tcPr>'
  o += '<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(a, 26, 'FFFFFF', 1, 0) + '</w:p>'
  // Dòng slogan chỉ in khi có (ô vẫn còn đoạn tên công ty ở trên nên luôn có ≥1 <w:p>).
  if (b) o += '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(b, 22, C.goldsoft, 0, 1) + '</w:p>'
  return o + '</w:tc></w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="auto"/></w:pPr></w:p>'
}
function stepsRow(items) {
  const w = Math.floor(9360 / items.length), widths = items.map(() => w)
  let o = tblOpen(widths) + '<w:tr>'
  items.forEach((it, k) => {
    o += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + ((k % 2 === 0) ? C.bar : C.bar2) + '"/><w:vAlign w:val="center"/></w:tcPr>'
    o += '<w:p><w:pPr><w:spacing w:before="40" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(it[0], 24, C.goldsoft, 1, 0) + '</w:p>'
    o += '<w:p><w:pPr><w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(it[1], 19, 'FFFFFF', 1, 0) + '</w:p>'
    o += '</w:tc>'
  })
  return o + '</w:tr>' + tblClose()
}
function contactRow(items) {
  const w = Math.floor(9360 / items.length), widths = items.map(() => w)
  let o = tblOpen(widths) + '<w:tr>'
  items.forEach(it => {
    o += '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="' + C.navy + '"/><w:vAlign w:val="center"/></w:tcPr>'
    o += '<w:p><w:pPr><w:spacing w:before="60" w:after="10" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(it[0], 19, C.goldsoft, 1, 0) + '</w:p>'
    o += '<w:p><w:pPr><w:spacing w:before="0" w:after="60" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' + runs(it[1], 21, 'FFFFFF', 1, 0) + '</w:p>'
    o += '</w:tc>'
  })
  return o + '</w:tr>' + tblClose()
}

const HEADER_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:hdr xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
  '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="2" w:color="' + C.h2 + '"/></w:pBdr>' +
  '<w:tabs><w:tab w:val="right" w:pos="9360"/></w:tabs>' +
  '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>' +
  '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="' + C.mute + '"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>' +
  '<w:t xml:space="preserve">' + x(TEN_DAY_DU) + '</w:t></w:r>' +
  '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="' + C.mute + '"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>' +
  '<w:tab/><w:t xml:space="preserve">' + x(MA_BG) + ' – BÁO GIÁ DỊCH VỤ</w:t></w:r></w:p></w:hdr>'

function footerRun(inner, italic) {
  return '<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/>' + (italic ? '<w:i/>' : '') +
    '<w:color w:val="' + C.mute + '"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr>' + inner + '</w:r>'
}
const FOOTER_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:ftr xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
  '<w:p><w:pPr><w:pBdr><w:top w:val="single" w:sz="6" w:space="2" w:color="' + C.line + '"/></w:pBdr>' +
  '<w:tabs><w:tab w:val="right" w:pos="9360"/></w:tabs>' +
  '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr>' +
  footerRun('<w:t xml:space="preserve">' + x([SLOGAN && '“' + SLOGAN + '”', DT_CHAN && 'ĐT: ' + DT_CHAN].filter(Boolean).join('  |  ')) + '</w:t>', true) +
  footerRun('<w:tab/><w:t xml:space="preserve">Trang </w:t>') +
  footerRun('<w:fldChar w:fldCharType="begin"/>') +
  footerRun('<w:instrText xml:space="preserve"> PAGE </w:instrText>') +
  footerRun('<w:fldChar w:fldCharType="separate"/>') +
  footerRun('<w:t>1</w:t>') +
  footerRun('<w:fldChar w:fldCharType="end"/>') +
  '</w:p></w:ftr>'

const STYLES_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr>' +
  '<w:rFonts w:ascii="Arial" w:eastAsia="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="21"/><w:szCs w:val="21"/>' +
  '<w:lang w:val="vi-VN"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>' +
  '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
  '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>'

const CONTENT_TYPES = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Default Extension="png" ContentType="image/png"/>' +
  '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
  '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
  '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' +
  '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>'

const ROOT_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'

const DOC_RELS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
  '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' +
  '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>' +
  '<Relationship Id="rIdLogo" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>'

// Khổ Letter, lề trái/phải 2,54cm. Giữ đúng số twip của bản chạy thử đã được duyệt.
const SECTPR = '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>' +
  '<w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1000" w:right="1440" w:bottom="1000" w:left="1440" w:header="560" w:footer="500" w:gutter="0"/>' +
  '<w:cols w:space="720"/></w:sectPr>'

const SCOPE_BLOCKS = [
  ['Công việc Kế toán – Khai thuế', [
    'Khai thuế môn bài hàng năm.',
    'Lập và nộp tờ khai thuế giá trị gia tăng định kỳ theo quy định.',
    'Lập và nộp tờ khai thuế thu nhập cá nhân định kỳ.',
    'Lập báo cáo quyết toán thuế TNDN và TNCN năm.',
    'Thông báo cho doanh nghiệp số tiền thuế phải nộp khi có phát sinh.',
  ]],
  ['Công việc làm Sổ sách Kế toán', [
    'Kiểm tra chứng từ đầu vào, đầu ra cho phù hợp với quy định của pháp luật.',
    'Phân loại, sắp xếp, đóng chứng từ kế toán.',
    'Định khoản, hạch toán và ghi sổ kế toán; theo dõi công nợ, hàng tồn kho và giá vốn.',
    'Lập và in các loại sổ sách kế toán, Báo cáo tài chính năm theo quy định.',
  ]],
  ['Công việc Tư vấn – Giải trình Thuế', [
    'Tư vấn kế toán, thuế và hóa đơn chứng từ trong phạm vi công việc thực hiện.',
    'Cảnh báo rủi ro thuế và cập nhật kịp thời các thông tư, nghị định mới.',
    'Hỗ trợ tư vấn về lao động, bảo hiểm xã hội, bảo hiểm y tế.',
    'Làm việc với cơ quan thuế khi có yêu cầu và phối hợp với công ty kiểm toán.',
    'Đại diện giải trình với cơ quan thuế trong phạm vi số liệu do ' + TEN + ' thực hiện.',
  ]],
  ['Giao nhận Chứng từ – Nộp Báo cáo', [
    'Nhận chứng từ từ khách hàng qua Drive / Zalo / trực tiếp.',
    'Nộp báo cáo thuế điện tử cho cơ quan thuế đúng thời hạn quy định.',
    'Gửi báo cáo tạm tính và xác nhận với khách hàng hàng tháng / quý.',
  ]],
]
// Mục 1.4 — phạm vi dịch vụ BHXH – HCNS (nguyên văn mẫu Giám đốc sửa 2026-09-11)
const BHXH_SCOPE = [
  ['Báo tăng lao động', 'Tiếp nhận thông tin nhân sự mới, kiểm tra hồ sơ và mức đóng; thực hiện hồ sơ báo tăng tham gia BHXH, BHYT, BHTN; theo dõi và thông báo kết quả'],
  ['Báo giảm lao động', 'Tiếp nhận thông tin người lao động nghỉ việc, kiểm tra thời điểm báo giảm; thực hiện hồ sơ báo giảm và theo dõi kết quả xử lý'],
  ['Điều chỉnh BHXH', 'Điều chỉnh mức đóng, chức danh và các thông tin của người lao động khi có thay đổi hoặc sai lệch; theo dõi kết quả điều chỉnh'],
  ['Theo dõi đóng BHXH hàng tháng', 'Kiểm tra số phải đóng, tình trạng đóng, các khoản truy đóng, điều chỉnh và phát sinh; thông báo cho Quý Công ty các khoản cần thực hiện'],
  ['Hồ sơ chế độ BHXH', 'Thực hiện hồ sơ ốm đau, thai sản, dưỡng sức và các chế độ phát sinh; kiểm tra hồ sơ, nộp hồ sơ, theo dõi và thông báo kết quả'],
  ['Giải trình với cơ quan BHXH', 'Rà soát hồ sơ khi có yêu cầu; chuẩn bị nội dung và tài liệu giải trình; làm việc với cơ quan BHXH theo phạm vi ủy quyền; bổ sung hồ sơ và theo dõi kết quả'],
  ['Theo dõi và xử lý hồ sơ', 'Theo dõi hồ sơ đã nộp, tiếp nhận yêu cầu bổ sung hoặc điều chỉnh, phối hợp xử lý và cập nhật tình trạng hồ sơ cho Quý Công ty'],
  ['Tư vấn BHXH', 'Hướng dẫn, giải đáp các vấn đề liên quan đến BHXH, BHYT, BHTN và các trường hợp phát sinh trong quá trình tham gia'],
  ['Lưu trữ hồ sơ', 'Quản lý và lưu trữ hồ sơ, chứng từ và kết quả thực hiện để phục vụ việc tra cứu, đối chiếu khi cần'],
]
const BHXH_DUTIES = [
  'Cung cấp đầy đủ, chính xác hồ sơ và thông tin của người lao động.',
  'Thông báo kịp thời các trường hợp tăng, giảm lao động, thay đổi mức đóng và phát sinh chế độ.',
  'Phối hợp ký, xác nhận hoặc bổ sung hồ sơ khi cần thiết.',
]
const STEP_ITEMS = [['01', 'Khảo sát nhu cầu'], ['02', 'Ký hợp đồng DV'], ['03', 'Tiếp nhận chứng từ'],
  ['04', 'Xử lý & Báo cáo'], ['05', 'Bàn giao & Lưu trữ']]

export function surveyRows(s) {
  const rows = []
  rows.push(['Tên công ty – Mã số thuế', (s.company || '—') + (s.mst ? '  –  ' + s.mst : '')])
  if (s.address) rows.push(['Địa chỉ', s.address])
  const contact = [s.contact, s.phone, s.email].filter(Boolean).join('  –  ')
  if (contact) rows.push(['Người liên hệ', contact])
  rows.push(['Ngành nghề kinh doanh', (SECTORS[s.sector] || SECTORS.tm).label + (s.customs ? ', có hoạt động xuất nhập khẩu' : '')])
  if (s.taxMix) rows.push(['Cơ cấu mặt hàng theo thuế suất', s.taxMix])
  rows.push(['Doanh thu', s.revenueYear ? vnd(s.revenueYear) + ' đồng/năm' : 'Chưa phát sinh'])
  const parts = []
  if (s.invIn) parts.push(vnd(s.invIn) + ' hóa đơn mua vào')
  if (s.invOut) parts.push(vnd(s.invOut) + ' hóa đơn bán ra')
  if (s.bankStmt) parts.push(vnd(s.bankStmt) + ' tờ sao kê ngân hàng')
  rows.push(['Số chứng từ bình quân/tháng',
    (s.docs > 0 ? vnd(s.docs) : 'Chưa phát sinh') + (parts.length ? '  (' + parts.join(' + ') + ')' : '')])
  if (Number(s.invRetail) > 0) {
    rows.push(['Hóa đơn bán lẻ từ máy tính tiền', vnd(s.invRetail) + ' hóa đơn/tháng  (xử lý theo file tổng hợp, không tính phí theo từng hóa đơn)'])
  }
  if (s.customs && s.customsCount) rows.push(['Tờ khai hải quan', s.customsCount])
  const labor = []
  if (s.laborBh) labor.push(s.laborBh + ' lao động tham gia BHXH')
  if (s.laborNoBh) labor.push(s.laborNoBh + ' lao động không tham gia BHXH')
  if (s.internalAcc) labor.push(s.internalAcc + ' kế toán nội bộ')
  if (labor.length) rows.push(['Nhân sự', labor.join('  –  ')])
  const tech = [s.software && ('Phần mềm kế toán: ' + s.software), s.einvoice && ('Hóa đơn điện tử: ' + s.einvoice)].filter(Boolean).join('  –  ')
  if (tech) rows.push(['Phần mềm – Hóa đơn', tech])
  rows.push(['Kỳ kê khai thuế', s.monthlyFiling ? 'Theo tháng' : 'Theo quý'])
  if (s.settled) rows.push(['Tình trạng quyết toán thuế', s.settled])
  return rows
}

// Các ghi chú in trong khung xanh cuối báo giá (nguyên văn mẫu Giám đốc sửa 2026-09-11).
export function noteLines(s) {
  const gc = []
  gc.push('Giá trên chưa bao gồm thuế GTGT và các khoản thuế, tiền phạt doanh nghiệp phải nộp cho Nhà nước.')
  gc.push('Phí áp dụng cho doanh nghiệp FDI phí cộng thêm 20%. Phí chưa bao gồm các báo cáo gửi cho Sở Tài chính với các báo cáo đầu tư. Phí dịch vụ báo cáo đầu tư hoặc báo cáo Ngân hàng Nhà nước là 2.000.000 đ/báo cáo.')
  gc.push('Phí phần mềm kế toán MISA ASP: ' + money(MISA_YEAR) + '/năm; chữ ký số, hóa đơn điện tử theo báo giá nhà cung cấp.')
  if (!s.wantHcns) gc.push('Phí tăng/giảm lao động từng lần: 500.000 đ/lần (áp dụng do Quý Công ty chưa sử dụng dịch vụ hành chính nhân sự của ' + TEN + ').')
  gc.push('Phí được cố định trong 01 năm tài chính, điều chỉnh nếu khối lượng thực tế thay đổi đáng kể so với khảo sát. Thanh toán theo thỏa thuận trong hợp đồng dịch vụ.')
  return gc
}

// Các dòng phí THÁNG in trong bảng báo giá gửi khách. Có đề xuất mức phí khác (Giám đốc duyệt) thì
// phần chênh dồn vào dòng "Dịch vụ kế toán – thuế trọn gói" để cộng các dòng ra ĐÚNG dòng TỔNG — khách
// không thấy bảng cộng lệch (chốt 2026-09-11; bản chạy thử cũ in dòng theo biểu phí mà tổng theo đề xuất).
// Chênh lớn tới mức dòng kế toán âm thì giữ nguyên dòng theo biểu phí, không in số âm.
export function printedMonthlyLines(fees, monthlyFinal) {
  const lines = (fees?.lines || []).filter(l => !l.yearly)
  const sum = lines.reduce((a, l) => a + (Number(l.fee) || 0), 0)
  const diff = Math.round(Number(monthlyFinal) || 0) - sum
  if (!diff) return lines
  return lines.map(l => {
    if (l.key !== 'base') return l
    const fee = (Number(l.fee) || 0) + diff
    return fee >= 0 ? { ...l, fee } : l
  })
}

// "2026-08-30" → "30 tháng 08 năm 2026" (in trên file Word)
export function dateText(iso) {
  const [y, m, d] = String(iso || '').split('-')
  return d && m && y ? d + ' tháng ' + m + ' năm ' + y : ''
}

// PHẦN I của mọi báo giá: giới thiệu, quy trình làm việc, phạm vi công việc kế toán và BHXH – HCNS.
function phanGioiThieu() {
  let b = ''
  b += para('PHẦN I.  GIỚI THIỆU VÀ QUY TRÌNH LÀM VIỆC CỦA ' + TEN_HOA, 24, C.h2, 1, 0, '', 0, 260, 120, C.gold)
  b += para('1.1   Giới thiệu về ' + TEN, 22, C.h3, 1, 0, '', 0, 180, 70, '')
  // Đoạn giới thiệu công ty: THUONG_HIEU.baoGia.gioiThieu (mỗi phần tử một đoạn, hỗ trợ **đậm**; "- " = gạch đầu dòng).
  GIOI_THIEU.forEach(t => {
    const gach = /^-\s+/.test(t)
    b += gach ? para('•  ' + t.replace(/^-\s+/, ''), SZP, C.ink, 0, 0, 'both', 284, 30, 30, '') : para(t, SZP, C.ink, 0, 0, 'both', 0, 50, 50, '')
  })
  b += oneCell('Cam kết: Chính xác  –  Kịp thời  –  Bảo mật  –  Tận tâm', C.boxbg, C.navy, 22, true, 'center', C.gold)
  b += para('1.2   Quy trình làm việc của ' + TEN + ' với Khách hàng', 22, C.h3, 1, 0, '', 0, 180, 70, '')
  b += stepsRow(STEP_ITEMS)

  b += para('1.3   Phạm vi công việc thực hiện', 22, C.h3, 1, 0, '', 0, 180, 70, '')
  SCOPE_BLOCKS.forEach(([title, items]) => {
    b += oneCell(title, C.bar, 'FFFFFF', 22, true, '', '')
    items.forEach(t => { b += para('•  ' + t, SZP, C.ink, 0, 0, 'both', 284, 30, 30, '') })
  })

  b += para('1.4   Phạm vi công việc dịch vụ bảo hiểm xã hội – hành chính nhân sự', 22, C.h3, 1, 0, '', 0, 180, 70, '')
  b += para(TEN_HOA + ' thực hiện các công việc liên quan đến bảo hiểm xã hội, bảo hiểm y tế, bảo hiểm thất nghiệp cho doanh nghiệp trên cơ sở hồ sơ, thông tin và chứng từ do Quý Công ty cung cấp:', SZP, C.ink, 0, 0, 'both', 0, 50, 50, '')
  const WB = [600, 2560, 6200]
  b += tblOpen(WB)
  b += tblRow(WB, ['STT', 'Hạng mục', 'Nội dung ' + TEN + ' thực hiện'], { header: true, fill: C.bar, color: 'FFFFFF', bold: true })
  BHXH_SCOPE.forEach(([name, desc], i) => { b += tblRow(WB, [String(i + 1), name, desc], { fill: i % 2 === 0 ? C.wash : '' }) })
  b += tblClose()
  b += oneCell('Trách nhiệm phối hợp của Quý Công ty', C.bar, 'FFFFFF', 22, true, '', '')
  BHXH_DUTIES.forEach(t => { b += para('•  ' + t, SZP, C.ink, 0, 0, 'both', 284, 30, 30, '') })
  b += para(TEN_HOA + ' thực hiện dịch vụ trên cơ sở hồ sơ và thông tin do Quý Công ty cung cấp. Thời gian hoàn tất hồ sơ phụ thuộc vào thời điểm nhận đủ hồ sơ và thời gian xử lý thực tế của cơ quan bảo hiểm xã hội.', 20, C.mute, 0, 1, 'both', 0, 40, 40, '')
  return b
}

// q: { quoteNo, quoteDate(ISO), survey, fees, monthlyFinal }
export function buildDocumentXml(q) {
  const s = q.survey, f = q.fees
  let b = ''
  b += banner(TEN_DAY_DU, SLOGAN ? '“' + SLOGAN + '”' : '', true)
  b += para('ĐỀ XUẤT DỊCH VỤ VÀ BÁO GIÁ', 30, C.gold, 1, 0, 'center', 0, 160, 120, '')
  b += para('Số: ' + q.quoteNo + '   |   Ngày ' + dateText(q.quoteDate) + '   |   Hiệu lực: 30 ngày', 22, C.h2, 1, 1, 'center', 0, 0, 140, '')
  b += para('Kính gửi: ' + (s.company || 'QUÝ KHÁCH HÀNG') + (s.mst ? '  –  MST ' + s.mst : ''), 22, C.h3, 1, 0, '', 0, 180, 70, '')
  b += para('Trước tiên, ' + TEN_HOA + ' xin gửi lời cảm ơn chân thành nhất đến sự quan tâm của Quý khách hàng đối với các dịch vụ của chúng tôi. Được đồng hành cùng Quý doanh nghiệp là niềm vinh dự lớn nhất của đội ngũ ' + TEN_HOA + '.', SZP, C.ink, 0, 0, 'both', 0, 50, 50, '')
  b += para((SLOGAN ? 'Với tiêu chí **“' + SLOGAN + '”**, chúng' : 'Chúng') + ' tôi luôn cố gắng hết mình vì sự thành công và phát triển của Quý doanh nghiệp. Căn cứ Phiếu khảo sát Quý Công ty đã cung cấp, ' + TEN_HOA + ' xin trân trọng gửi đến Quý khách hàng đề xuất dịch vụ và báo giá chi tiết như sau:', SZP, C.ink, 0, 0, 'both', 0, 50, 50, '')

  b += phanGioiThieu()

  b += para('PHẦN II.  KHẢO SÁT VÀ BÁO GIÁ CỤ THỂ', 24, C.h2, 1, 0, '', 0, 260, 120, C.gold)
  b += para('2.1   Thông tin ghi nhận từ khảo sát', 22, C.h3, 1, 0, '', 0, 180, 70, '')
  const W2 = [3300, 6060]
  b += tblOpen(W2)
  surveyRows(s).forEach((r, i) => { b += tblRow(W2, r, { fill: i % 2 === 0 ? C.wash : '' }) })
  b += tblClose()

  const notes = (s.notes || '').split('\n').map(t => t.trim()).filter(Boolean)
  if (notes.length) {
    b += para('2.2   Lưu ý của ' + TEN + ' dành cho Quý Công ty', 22, C.h3, 1, 0, '', 0, 180, 70, '')
    notes.forEach(t => { b += para('•  ' + t, SZP, C.ink, 0, 0, 'both', 284, 30, 30, '') })
  }

  b += para((notes.length ? '2.3' : '2.2') + '   Báo giá dịch vụ', 22, C.h3, 1, 0, '', 0, 180, 70, '')
  const W3 = [600, 5560, 3200]
  b += tblOpen(W3)
  b += tblRow(W3, ['STT', 'Nội dung dịch vụ', 'Phí dịch vụ (VNĐ)'], { header: true, fill: C.bar, color: 'FFFFFF', bold: true })
  let i = 0
  if (q.items && q.items.length) {
    // Báo giá đã tách dòng (2026-11): in đúng từng khoản kèm cách thu, nhóm phí tháng lên trước rồi
    // tới khoản một lần / mỗi năm, cuối mỗi nhóm có dòng tổng cho khách dễ đối chiếu.
    const nhan = { monthly: '/tháng', once: 'một lần', yearly: '/năm', multi: 'một lần' }
    const thang = q.items.filter(it => it.billing === 'monthly')
    const khac = q.items.filter(it => it.billing !== 'monthly')
    const tt = totalsFromItems(q.items)
    const dong = it => {
      i++
      const ghi = [it.note, it.to_savitax === false ? 'thanh toán trực tiếp cho nhà cung cấp' : null,
        it.billing === 'multi' ? money(it.amount) + ' × ' + (it.months || 1) + ' tháng' : null].filter(Boolean).join('; ')
      b += tblRow(W3, [String(i), it.service + (ghi ? ' (' + ghi + ')' : ''),
        (Number(it.amount) > 0 ? money(lineTotal(it)) + ' ' + nhan[it.billing] : 'Thỏa thuận')], {})
    }
    thang.forEach(dong)
    if (thang.length) b += tblRow(W3, ['', 'TỔNG PHÍ HÀNG THÁNG', money(tt.monthly + tt.other.monthly) + '/tháng'],
      { fill: C.boxbg, color: C.gold, bold: true })
    khac.forEach(dong)
    const motLan = tt.once + tt.other.once
    if (motLan > 0) b += tblRow(W3, ['', 'TỔNG CÁC KHOẢN THU MỘT LẦN', money(motLan)], { fill: C.wash, bold: true })
  } else {
    printedMonthlyLines(f, q.monthlyFinal).forEach(l => {
      i++
      b += tblRow(W3, [String(i), l.label, money(l.fee) + '/tháng'], {})
    })
    b += tblRow(W3, ['', 'TỔNG PHÍ HÀNG THÁNG', money(q.monthlyFinal) + '/tháng'], { fill: C.boxbg, color: C.gold, bold: true })
  }
  b += tblClose()

  if (f.optional && f.optional.length) {
    b += para((notes.length ? '2.4' : '2.3') + '   Dịch vụ tùy chọn theo nhu cầu', 22, C.h3, 1, 0, '', 0, 180, 70, '')
    b += tblOpen(W3)
    b += tblRow(W3, ['STT', 'Nội dung dịch vụ', 'Phí dịch vụ (VNĐ)'], { header: true, fill: C.bar, color: 'FFFFFF', bold: true })
    f.optional.forEach((o, k) => {
      // Khoản "báo phí riêng" (trên 10 lao động) in chữ Thỏa thuận thay vì 0 đ.
      const tien = o.negotiable ? 'Thỏa thuận' : money(o.fee) + '/' + o.unit
      b += tblRow(W3, [String(k + 1), o.label + (o.note ? ' (' + o.note + ')' : ''), tien], {})
    })
    b += tblClose()
  }

  b += oneCell('**Ghi chú:**<br>' + noteLines(s).map(t => '•  ' + t).join('<br>'), C.navy, 'FFFFFF', 21, false, '', '')

  b += para('CẢM ƠN QUÝ KHÁCH ĐÃ CHO PHÉP ' + TEN_HOA + ' LÀ NGƯỜI BẠN ĐỒNG HÀNH VÌ SỰ PHÁT TRIỂN CỦA QUÝ DOANH NGHIỆP', 24, C.gold, 1, 0, 'center', 0, 140, 60, '')
  // Bỏ ô để trống; không còn ô nào thì không in hàng liên hệ (bảng 0 ô là file hỏng).
  const lienHe = [['Hotline', HOTLINE_BG], ['Email', PL.email], ['Website', PL.website]].filter(it => it[1])
  if (lienHe.length) b += contactRow(lienHe)

  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:body>' + b + SECTPR + '</w:body></w:document>'
}

// Trả Uint8Array của file .docx
export function buildQuoteDocx(q) { return dongGoi(buildDocumentXml(q)) }

const NS_ANH = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"'
export function dongGoi(documentXml, tieuDeTrang) {
  const zip = new PizZip()
  zip.file('[Content_Types].xml', CONTENT_TYPES)
  zip.file('_rels/.rels', ROOT_RELS)
  // Ảnh trong thân văn bản cần khai báo không gian tên wp / a / pic ở thẻ gốc (Word không nhận khai báo rải rác).
  zip.file('word/document.xml', documentXml.replace('<w:document ', '<w:document ' + NS_ANH + ' '))
  zip.file('word/media/logo.png', LOGO_PNG_BASE64, { base64: true })
  zip.file('word/_rels/document.xml.rels', DOC_RELS)
  zip.file('word/styles.xml', STYLES_XML)
  zip.file('word/header1.xml', tieuDeTrang ? HEADER_XML.replace(x(MA_BG) + ' – BÁO GIÁ DỊCH VỤ', x(tieuDeTrang)) : HEADER_XML)
  zip.file('word/footer1.xml', FOOTER_XML)
  return zip.generate({ type: 'uint8array', compression: 'DEFLATE' })
}

// ── BÁO GIÁ TỔNG QUÁT (anh yêu cầu 02/12/2026) ───────────────────────────────────────────────────────────
// Biểu phí đầy đủ cho MỌI loại hình, không cần phiếu khảo sát — gửi khách mới hỏi giá chung. Mọi con số đọc THẲNG
// từ lib/salesPricing.js (cùng biểu phí engine tính báo giá cụ thể) → đổi biểu phí là file này đổi theo.
function nhanBac(tiers, k) {
  const cap = tiers[k][0]
  if (k === 0) return 'Không phát sinh chứng từ'
  const tu = (tiers[k - 1][0] || 0) + 1
  return (tu === 1 ? 'Từ 1' : 'Từ ' + tu) + ' đến ' + cap + ' chứng từ'
}
// Tiêu đề mục dính với đoạn ngay sau (không nằm trơ cuối trang). keepNext phải đứng ĐẦU <w:pPr>.
export const tieuDe = (...a) => para(...a).replace('<w:pPr>', '<w:pPr><w:keepNext/>')
// Các bảng biểu phí (kế toán theo 3 nhóm ngành, theo doanh thu, HCNS, dịch vụ khác, MISA). m = số mục cha.
// Bộ vẽ Word cho phanBieuPhi — gọi đúng các hàm dựng như trước (file ra không đổi một byte). Bản in HTML của hợp đồng
// (lib/hopDongHtml.js) truyền bộ vẽ HTML có cùng các hàm, nên Word và PDF luôn cùng một nội dung.
const MAU_DONG = { wash: C.wash, box: C.boxbg, '': '' }
export const VE_WORD = {
  muc3: t => tieuDe(t, 22, C.h3, 1, 0, '', 0, 180, 70, ''),
  ghiNghieng: t => para(t, SZP, C.ink, 0, 1, 'both', 0, 30, 60, ''),
  dai: t => oneCell(t, C.bar, 'FFFFFF', 21, true, '', ''),
  gach: ds => ds.map(t => para('•  ' + t, SZP, C.ink, 0, 0, 'both', 284, 30, 30, '')).join(''),
  // dong: [{ o: [ô…], nen: 'wash' | 'box' | '', dam }]; nenDau: màu hàng tiêu đề ('bar' | 'bar2')
  bang: (W, dau, dong, nenDau) => tblOpen(W) + tblRow(W, dau, { header: true, fill: C[nenDau || 'bar'], color: 'FFFFFF', bold: true }) +
    dong.map(d => tblRow(W, d.o, d.dam ? { fill: MAU_DONG[d.nen || ''], bold: true } : { fill: MAU_DONG[d.nen || ''] })).join('') + tblClose(),
}
// Phụ lục 01 của HỢP ĐỒNG (mẫu MB05 bản 03/12/2026) khác báo giá vài dòng — CHỈ đổi chữ in trên hợp đồng, KHÔNG đổi
// bảng phí tính báo giá (salesPricing). Báo giá / báo giá tổng quát gọi không có cờ → không đổi một byte.
const HD_DOI_TEN = {
  hoso_bandau: 'Hồ sơ pháp lý ban đầu tại cơ quan thuế',
  chuyen_quan: 'Hồ sơ chuyển địa chỉ trụ sở khác cơ quan thuế quản lý',
  hcns_bandau: 'Xây dựng bộ hồ sơ hành chính nhân sự ban đầu (dưới 20 nhân sự)',
}
const HD_DOI_DVT = { dao_tao: '02 ngày' }
const HD_THEM = [{ k: 'hddt_dk', label: 'Đăng ký sử dụng hóa đơn điện tử với cơ quan thuế (xin cấp hóa đơn)', fee: 1500000, unit: 'lần' }]
export function phanBieuPhi(m, phamViHcns = '', V = VE_WORD, hopDong = false) {
  let b = ''
  b += V.muc3(m + '.1   Dịch vụ kế toán – thuế trọn gói (phí hằng tháng)')
  b += V.ghiNghieng('Số chứng từ = hóa đơn mua vào + hóa đơn bán ra + số tờ sao kê ngân hàng bình quân mỗi tháng.')
  const W = [4160, 2600, 2600]
  Object.values(SECTORS).forEach((sec, n) => {
    b += V.dai('Nhóm ' + (n + 1) + ' – ' + sec.name.toUpperCase() + ': ' + sec.label.toLowerCase())
    b += V.bang(W, ['Số chứng từ / tháng', 'Không có tờ khai hải quan', 'Có tờ khai hải quan'], [
      ...sec.tiers.map((t, k) => ({ o: [nhanBac(sec.tiers, k), money(t[1]), money(t[2])], nen: k % 2 === 0 ? 'wash' : '' })),
      { o: ['Trên ' + sec.tiers[sec.tiers.length - 1][0] + ' chứng từ', 'Theo doanh thu (mục ' + m + '.2)', 'Theo doanh thu (mục ' + m + '.2)'], nen: 'box', dam: true },
    ], 'bar2')
  })
  b += V.gach([
    'Doanh nghiệp kê khai thuế **theo tháng**: phí cộng thêm **20%** so với kê khai theo quý.',
    'Hóa đơn bán lẻ từ máy tính tiền / phần mềm bán hàng xử lý theo file tổng hợp, không tính phí theo từng hóa đơn.',
    hopDong
      ? 'Lập Báo cáo tài chính và quyết toán thuế năm: **đã bao gồm** trong phí dịch vụ kế toán – thuế trọn gói; trường hợp chỉ sử dụng riêng dịch vụ này, phí **bằng 01 tháng phí** dịch vụ kế toán.'
      : 'Lập Báo cáo tài chính và quyết toán thuế năm: **bằng 01 tháng phí** dịch vụ kế toán.',
    'Hoàn thiện, rà soát sổ sách kế toán các kỳ trước: **bằng 80%** phí dịch vụ kế toán trọn gói mỗi tháng cần hoàn thiện.',
  ])

  b += V.muc3(m + '.2   Doanh nghiệp có khối lượng chứng từ lớn (vượt bậc cao nhất ở mục ' + m + '.1)')
  const W2 = [600, 5560, 3200]
  b += V.bang(W2, ['STT', 'Doanh thu năm', 'Phí dịch vụ (VNĐ)'], [
    ...REVENUE_TIERS.map((t, k) => ({ o: [String(k + 1), t[2], money(hopDong && t[0] === 0 ? 1000000 : t[1]) + '/tháng'], nen: k % 2 === 0 ? 'wash' : '' })),
    { o: [String(REVENUE_TIERS.length + 1), 'Trên 30 tỷ đồng/năm', 'Thỏa thuận'], nen: REVENUE_TIERS.length % 2 === 0 ? 'wash' : '' },
  ])

  const tenHcns = hopDong ? 'Hành chính nhân sự – BHXH' : 'Hành chính nhân sự – tiền lương – BHXH'
  b += V.muc3(m + '.3   Dịch vụ ' + tenHcns.charAt(0).toLowerCase() + tenHcns.slice(1))
  b += V.bang(W2, ['STT', 'Nội dung dịch vụ', 'Phí dịch vụ (VNĐ)'], [
    { o: ['1', tenHcns + ' hằng tháng' + phamViHcns, money(HCNS_PER_HEAD) + '/lao động/tháng'], nen: 'wash' },
    { o: ['2', 'Tăng / giảm lao động từng lần (khi chưa dùng dịch vụ hằng tháng)', money(hopDong ? 1000000 : 500000) + '/lần'] },
  ])

  b += V.muc3(m + '.4   Dịch vụ khác theo nhu cầu')
  b += V.bang(W2, ['STT', 'Nội dung dịch vụ', 'Phí dịch vụ (VNĐ)'],
    (hopDong ? [...EXTRA_SERVICES.map(e => ({ ...e, label: HD_DOI_TEN[e.k] || e.label, unit: HD_DOI_DVT[e.k] || e.unit })), ...HD_THEM] : EXTRA_SERVICES)
      .map((e, k) => ({ o: [String(k + 1), e.label, e.negotiable ? 'Thỏa thuận' : money(e.fee) + '/' + e.unit], nen: k % 2 === 0 ? 'wash' : '' })))

  b += V.muc3(m + '.5   Phần mềm kế toán MISA ASP (Quý Công ty thanh toán trực tiếp cho MISA)')
  b += V.bang(W2, ['STT', 'Gói phần mềm', 'Phí (VNĐ)'], MISA_PACKAGES.map((g, k) => {
    const ghi = [g.bonus ? 'tặng ' + vnd(g.bonus) + ' số hóa đơn' : null, g.list > g.fee ? 'giá niêm yết ' + money(g.list) : null, g.recommended ? 'khuyên dùng' : null].filter(Boolean).join('; ')
    return { o: [String(k + 1), 'MISA ASP – ' + g.years + ' năm' + (ghi ? ' (' + ghi + ')' : ''), money(g.fee) + '/gói'], nen: k % 2 === 0 ? 'wash' : '' }
  }))
  return b
}
export function buildGeneralDocumentXml(q) {
  let b = ''
  b += banner(TEN_DAY_DU, SLOGAN ? '“' + SLOGAN + '”' : '', true)
  b += para('BÁO GIÁ DỊCH VỤ TỔNG QUÁT', 30, C.gold, 1, 0, 'center', 0, 160, 120, '')
  b += para('Ngày ' + dateText(q.quoteDate) + '   |   Áp dụng cho mọi loại hình doanh nghiệp', 22, C.h2, 1, 1, 'center', 0, 0, 140, '')
  b += para('Kính gửi: QUÝ KHÁCH HÀNG', 22, C.h3, 1, 0, '', 0, 180, 70, '')
  b += para('Trước tiên, ' + TEN_HOA + ' xin gửi lời cảm ơn chân thành nhất đến sự quan tâm của Quý khách hàng đối với các dịch vụ của chúng tôi. ' + (SLOGAN ? 'Với tiêu chí **“' + SLOGAN + '”**, chúng' : 'Chúng') + ' tôi luôn cố gắng hết mình vì sự thành công và phát triển của Quý doanh nghiệp.', SZP, C.ink, 0, 0, 'both', 0, 60, 60, '')
  b += para('Báo giá này là **biểu phí chung** cho mọi loại hình. Để có mức phí chính xác cho riêng Quý Công ty, kính mời Quý Công ty điền Phiếu khảo sát ' + MA_KS + ', ' + TEN_HOA + ' sẽ gửi báo giá cụ thể trong vòng 24 giờ làm việc.', SZP, C.ink, 0, 0, 'both', 0, 60, 60, '')
  b += phanGioiThieu()

  b += tieuDe('PHẦN II.  BIỂU PHÍ DỊCH VỤ', 24, C.h2, 1, 0, '', 0, 260, 120, C.gold)
  b += phanBieuPhi('2', ' (phạm vi tại mục 1.4)')

  b += oneCell('**Ghi chú:**<br>' + noteLines({ wantHcns: true }).map(t => '•  ' + t).join('<br>'), C.navy, 'FFFFFF', 21, false, '', '')
  b += para('CẢM ƠN QUÝ KHÁCH ĐÃ QUAN TÂM ĐẾN DỊCH VỤ CỦA ' + TEN_HOA, 24, C.gold, 1, 0, 'center', 0, 140, 60, '')
  const lienHeTq = [['Hotline', HOTLINE_BG], ['Email', PL.email], ['Website', PL.website]].filter(it => it[1])
  if (lienHeTq.length) b += contactRow(lienHeTq)
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:body>' + b + SECTPR + '</w:body></w:document>'
}
export function buildGeneralQuoteDocx(q) { return dongGoi(buildGeneralDocumentXml(q || {})) }
// <tiền tố>.MB03.BÁO GIÁ TỔNG QUÁT_<TÊN CÔNG TY>_DD.MM.YYYY.docx
export function generalQuoteFileName(quoteDate) {
  const { y, m, d } = dmyParts(quoteDate)
  return MA_BG + '.BÁO GIÁ TỔNG QUÁT_' + TEN_HOA + '_' + d + '.' + m + '.' + y + '.docx'
}

// ── Quy ước tên file/thư mục Drive (tài liệu bàn giao mục 9) ─────────────────
export function safeName(s) { return String(s || 'KHACH HANG').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim() }
function dmyParts(iso) { const [y, m, d] = String(iso || '').split('-'); return { y, m, d } }
// DD-MM-YY_Tên Công ty
export function folderName(quoteDate, company) {
  const { y, m, d } = dmyParts(quoteDate)
  return d + '-' + m + '-' + String(y).slice(2) + '_' + safeName(company)
}
// <tiền tố>.MB03.BÁO GIÁ_Tên_DD.MM.YYYY.docx (vd AF.MB03.BÁO GIÁ_…)
export function quoteFileName(quoteDate, company) {
  const { y, m, d } = dmyParts(quoteDate)
  return MA_BG + '.BÁO GIÁ_' + safeName(company).slice(0, 80) + '_' + d + '.' + m + '.' + y + '.docx'
}
// <tiền tố>.MB01.KHẢO SÁT_Tên_DD.MM.YYYY.docx
export function surveyFileName(quoteDate, company) {
  const { y, m, d } = dmyParts(quoteDate)
  return MA_KS + '.KHẢO SÁT_' + safeName(company).slice(0, 80) + '_' + d + '.' + m + '.' + y + '.docx'
}

// Bộ dựng dùng chung cho hợp đồng Word (lib/hopDongDocx.js) — cùng giao diện báo giá MB03.
export { C, SZP, x, runs, para, cellPara, tblOpen, tblRow, tblClose, oneCell, banner, contactRow }
