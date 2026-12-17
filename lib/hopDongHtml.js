// HỢP ĐỒNG DỊCH VỤ — bản in (nút "Xuất PDF" ở thẻ công ty): cùng NỘI DUNG với bản Word (noiDungHopDong trong
// lib/hopDongDocx.js), chỉ khác bộ vẽ → Word và PDF không bao giờ lệch nhau. Giao diện báo giá MB03.
// In bằng Chrome: thead / tfoot của bảng khung lặp lại đầu trang – chân trang trên MỖI trang in.
import { C, phanBieuPhi } from './salesDocx.js'
import { noiDungHopDong, BEN_B, MA_HD } from './hopDongDocx.js'
import { THUONG_HIEU } from './thuongHieu.js'
import { LOGO_PNG_BASE64 } from './logoNhung.js'

const PL = THUONG_HIEU.phapLy || {}
// Chân trang: slogan | điện thoại ……… website (mục nào trống thì bỏ)
const CHAN_TRAI = [THUONG_HIEU.slogan && '“' + THUONG_HIEU.slogan + '”', (PL.hotline || PL.dienThoai) && 'ĐT: ' + (PL.hotline || PL.dienThoai)].filter(Boolean).join('  |  ')

const e = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
// **đậm** + <br> như bộ vẽ Word
const chu = s => e(s).replace(/&lt;br&gt;/g, '<br>').split('**').map((c, i) => (i % 2 ? '<b>' + c + '</b>' : c)).join('')
const MAU = { wash: '#' + C.wash, box: '#' + C.boxbg, '': '' }
const phanTram = W => { const t = W.reduce((a, x) => a + x, 0); return W.map(x => (x / t * 100).toFixed(2) + '%') }
const so = t => /^[0-9.,%\-\s đ/]+$/.test(String(t))

function bang(W, dau, dong, nenDau = 'bar', canTrai = false) {
  const pt = phanTram(W)
  let h = '<table class="bang"><colgroup>' + pt.map(w => '<col style="width:' + w + '">').join('') + '</colgroup>'
  if (dau) h += '<thead><tr>' + dau.map((c, k) => '<th style="background:#' + C[nenDau] + ';text-align:' + (k ? 'center' : 'left') + '">' + chu(c) + '</th>').join('') + '</tr></thead>'
  h += '<tbody>' + dong.map(d => '<tr style="' + (MAU[d.nen || ''] ? 'background:' + MAU[d.nen] + ';' : '') + (d.dam ? 'font-weight:bold;' : '') + '">' +
    d.o.map((c, k) => '<td style="text-align:' + (!canTrai && k > 0 && so(c) ? 'center' : 'left') + '">' + chu(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table>'
  return h
}

// Bộ vẽ HTML cho bảng biểu phí (cùng tên hàm với VE_WORD ở salesDocx.js)
const VE_BP = {
  muc3: t => '<h3>' + chu(t) + '</h3>',
  ghiNghieng: t => '<p class="nghieng">' + chu(t) + '</p>',
  dai: t => '<div class="dai">' + chu(t) + '</div>',
  gach: ds => '<ul>' + ds.map(t => '<li>' + chu(t) + '</li>').join('') + '</ul>',
  bang: (W, dau, dong, nenDau) => bang(W, dau, dong, nenDau),
}

// Bộ vẽ HTML cho hợp đồng (cùng tên hàm với VE_HD_WORD ở hopDongDocx.js)
const VE_HD_HTML = {
  dai2: (a, b, coLogo) => (coLogo
    ? '<div class="banner co-logo"><img class="logo" alt="" src="data:image/png;base64,' + LOGO_PNG_BASE64 + '"/><div class="chu"><div class="b1">' + chu(a) + '</div>' + (b ? '<div class="b2">' + chu(b) + '</div>' : '') + '</div></div>'
    : '<div class="banner"><div class="b1">' + chu(a) + '</div><div class="b2">' + chu(b) + '</div></div>'),
  tieuDeLon: t => '<h1>' + chu(t) + '</h1>',
  soHD: t => '<p class="sohd">' + chu(t) + '</p>',
  canCu: t => '<p class="cancu">•&nbsp;&nbsp;' + chu(t) + '</p>',
  doan: t => '<p>' + chu(t) + '</p>',
  doanDinhSau: t => '<p class="dinh">' + chu(t) + '</p>',
  muc: t => '<h2>' + chu(t) + '</h2>',
  muc2: t => '<h4>' + chu(t) + '</h4>',
  gach: ds => '<ul>' + ds.map(t => '<li>' + chu(t) + '</li>').join('') + '</ul>',
  bangBen: (tieuDeBen, dong) => '<div class="ben">' + VE_BP.dai(tieuDeBen) +
    bang([2600, 6760], null, dong.map(([k, v], i) => ({ o: [k, v], nen: i % 2 === 0 ? 'wash' : '' })), 'bar', true) + '</div>',
  hopPhi: t => '<div class="hopphi">' + chu(t) + '</div>',
  oKy: tenA => '<table class="ky"><tr>' + [['ĐẠI DIỆN BÊN A', tenA], ['ĐẠI DIỆN BÊN B', BEN_B.daiDien.toUpperCase()]].map(([vt, ten]) =>
    '<td><div class="vt">' + vt + '</div><div class="gc">(Ký, ghi rõ họ tên, đóng dấu)</div><div class="cho"></div><div class="ten">' + e(ten || '') + '</div></td>').join('') + '</tr></table>',
  ngatTrang: () => '<div class="ngat"></div>',
  bieuPhi: (m, hd) => phanBieuPhi(m, '', VE_BP, hd),
  ghiChu: ds => '<div class="ghichu"><b>Ghi chú:</b><ul>' + ds.map(t => '<li>' + chu(t) + '</li>').join('') + '</ul></div>',
}

export function buildContractHtml(h) {
  const than = noiDungHopDong(h, VE_HD_HTML)
  const tenA = (h.benA && h.benA.ten) || 'Khách hàng'
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8">
<title>Hợp đồng dịch vụ - ${e(tenA)}</title>
<style>
  @page { size: A4; margin: 12mm 18mm 12mm 25mm }
  * { box-sizing: border-box }
  body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 10.5pt; line-height: 1.4; color: #${C.ink}; background: #e9e9ee;
    -webkit-print-color-adjust: exact; print-color-adjust: exact }
  .trang { background: #fff; max-width: 210mm; margin: 0 auto; padding: 0 18mm 0 25mm }
  table.khung { width: 100%; border-collapse: collapse }
  table.khung > thead td, table.khung > tfoot td { padding: 0 }
  .dau { display: flex; justify-content: space-between; font-size: 8pt; color: #${C.mute}; border-bottom: 1px solid #${C.h2}; padding: 8px 0 3px; margin-bottom: 8px }
  .chan { display: flex; justify-content: space-between; font-size: 8pt; color: #${C.mute}; border-top: 1px solid #${C.line}; padding: 3px 0 8px; margin-top: 8px; font-style: italic }
  .banner { background: #${C.navy}; color: #fff; text-align: center; padding: 9px 6px; border-bottom: 3px solid #${C.gold}; margin: 4px 0 6px }
  .banner.co-logo { display: flex; align-items: stretch; padding: 0; text-align: center }
  .banner.co-logo .logo { width: 36mm; height: 22mm; object-fit: contain; background: #fff; padding: 2mm; box-sizing: border-box; flex: none }
  .banner.co-logo .chu { flex: 1; display: flex; flex-direction: column; justify-content: center; padding: 6px }
  .banner .b1 { font-weight: bold; font-size: 13pt } .banner .b2 { font-style: italic; color: #${C.goldsoft}; font-size: 11pt }
  h1 { text-align: center; color: #${C.gold}; font-size: 16pt; margin: 10px 0 2px }
  .sohd { text-align: center; color: #${C.h2}; font-weight: bold; font-style: italic; font-size: 11pt; margin: 0 0 8px }
  .cancu { color: #${C.mute}; font-style: italic; margin: 1px 0 1px 14px }
  p { margin: 3px 0; text-align: justify }
  h2 { color: #${C.h2}; font-size: 11pt; margin: 12px 0 4px; padding-bottom: 2px; border-bottom: 1px solid #${C.gold}; break-after: avoid }
  h3 { color: #${C.h3}; font-size: 11pt; margin: 10px 0 4px; break-after: avoid }
  h4 { color: #${C.h3}; font-size: 10.5pt; margin: 6px 0 2px; break-after: avoid }
  .nghieng { font-style: italic }
  ul { margin: 2px 0 4px; padding-left: 18px } li { margin: 2px 0; text-align: justify }
  .dai { background: #${C.bar}; color: #fff; font-weight: bold; padding: 5px 8px; margin-top: 6px; break-after: avoid }
  table.bang { width: 100%; border-collapse: collapse; margin-bottom: 6px; break-inside: auto }
  table.bang th, table.bang td { border: 1px solid #${C.line}; padding: 3px 6px; vertical-align: middle }
  table.bang th { color: #fff } table.bang tr { break-inside: avoid }
  .ben { margin: 6px 0 } .ben table.bang { margin-bottom: 0 }
  .hopphi { background: #${C.boxbg}; border: 1.5px solid #${C.gold}; padding: 6px 9px; margin: 4px 0 }
  .ghichu { background: #${C.navy}; color: #fff; padding: 7px 9px; margin: 8px 0; font-size: 10pt; break-inside: avoid }
  table.ky { width: 100%; margin: 10px 0 4px; break-inside: avoid } table.ky td { width: 50%; text-align: center; vertical-align: top }
  .ky .vt { font-weight: bold; color: #${C.navy} } .ky .gc { font-size: 9pt; font-style: italic; color: #${C.mute} }
  .ky .cho { height: 62px } .ky .ten { font-weight: bold }
  p.dinh { break-after: avoid }
  .ngat { break-after: page }
  .nut { position: fixed; top: 10px; right: 14px; z-index: 9 }
  .nut button { cursor: pointer; border: none; padding: 8px 18px; border-radius: 6px; font-size: 11pt; font-weight: bold; background: #${C.navy}; color: #fff }
  @media screen { .trang { box-shadow: 0 0 10px rgba(0,0,0,.15); min-height: 100vh } }
  @media print { body { background: #fff } .trang { padding: 0; max-width: none } .nut { display: none } }
</style></head><body>
<div class="nut"><button onclick="window.print()">🖨️ In / Lưu PDF</button></div>
<div class="trang"><table class="khung">
  <thead><tr><td><div class="dau"><span>${e(BEN_B.ten)}</span><span>${e(MA_HD)} – HỢP ĐỒNG DỊCH VỤ</span></div></td></tr></thead>
  <tfoot><tr><td><div class="chan"><span>${e(CHAN_TRAI)}</span><span>${e(PL.website || '')}</span></div></td></tr></tfoot>
  <tbody><tr><td>${than}</td></tr></tbody>
</table></div>
</body></html>`
}
