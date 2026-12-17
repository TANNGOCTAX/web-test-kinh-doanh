// HỢP ĐỒNG DỊCH VỤ dạng Word (mẫu <tiền tố>.MB05) — cùng giao diện báo giá MB03 (dải tiêu đề xanh, Arial, bảng kẻ xanh nhạt).
// Điều khoản theo mẫu hợp đồng dịch vụ của đơn vị chuyển giao (bản 03/12/2026) — đọc lại và chỉnh cho đúng thực tế công ty trước khi dùng; Phụ lục 01 lấy thẳng
// biểu phí hiện hành (lib/salesPricing.js qua phanBieuPhi) — trước đây phụ lục là bảng gõ tay đã lệch biểu phí.
// Hàm thuần: nhận số liệu, trả Uint8Array .docx. Kiểm: node scripts/test-hop-dong-docx.mjs
import {
  C, SZP, para, oneCell, tblOpen, tblRow, tblClose, banner, cellPara, tieuDe, phanBieuPhi, noteLines, dongGoi,
} from './salesDocx.js'
import { THUONG_HIEU, maBieuMau } from './thuongHieu.js'

// Thông tin Bên B — đọc từ lib/thuongHieu.js (phapLy), không ghi ở đây
const PL = THUONG_HIEU.phapLy || {}
export const BEN_B = {
  ten: PL.tenDayDu || THUONG_HIEU.ten,
  diaChi: PL.diaChi || '',
  mst: PL.maSoThue || '',
  tenTaiKhoan: PL.chuTaiKhoan || '',
  nganHang: [PL.nganHang, PL.chiNhanh].filter(Boolean).join(' – '),
  stk: PL.soTaiKhoan || '',
  daiDien: PL.nguoiDaiDien || '',
  chucVu: PL.chucVu || '',
  dienThoai: PL.dienThoai || '',
}
const SLOGAN = THUONG_HIEU.slogan ? '“' + THUONG_HIEU.slogan + '”' : ''
export const MA_HD = maBieuMau('MB05')

export const TRONG = '……………………………'

// Bảng 2 cột nhãn – giá trị (thông tin một bên)
function bangBen(tieuDeBen, dong) {
  const W = [2600, 6760]
  let b = oneCell(tieuDeBen, C.bar, 'FFFFFF', 21, true, '', '')
  b += tblOpen(W)
  dong.forEach(([k, v], i) => { b += tblRow(W, [k, v], { fill: i % 2 === 0 ? C.wash : '', left: true }) })
  return b + tblClose()
}

// Ô ký: 2 cột, không kẻ khung
function oKy(tenA) {
  const cot = (vaiTro, ten) => '<w:tc><w:tcPr><w:tcW w:w="4680" w:type="dxa"/></w:tcPr>' +
    cellPara('**' + vaiTro + '**', SZP, C.navy, false, 'center', false) +
    cellPara('(Ký, ghi rõ họ tên, đóng dấu)', 19, C.mute, false, 'center', true) +
    cellPara('', SZP, C.ink, false, 'center', false).repeat(3) +
    cellPara('**' + (ten || '') + '**', SZP, C.ink, false, 'center', false) + '</w:tc>'
  return '<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>' +
    ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(s => '<w:' + s + ' w:val="none" w:sz="0" w:space="0" w:color="auto"/>').join('') +
    '</w:tblBorders></w:tblPr><w:tblGrid><w:gridCol w:w="4680"/><w:gridCol w:w="4680"/></w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>' +
    cot('ĐẠI DIỆN BÊN A', tenA) + cot('ĐẠI DIỆN BÊN B', BEN_B.daiDien.toUpperCase()) +
    '</w:tr></w:tbl><w:p><w:pPr><w:spacing w:after="0" w:line="120" w:lineRule="auto"/></w:pPr></w:p>'
}

// Bộ vẽ Word. Bản in HTML (lib/hopDongHtml.js) có bộ vẽ cùng tên hàm → Word và PDF luôn cùng một nội dung.
// Chữ đưa vào đây dùng **đậm** và <br> xuống dòng.
const VE_HD_WORD = {
  dai2: (a, b, coLogo) => banner(a, b, coLogo),
  tieuDeLon: t => para(t, 32, C.gold, 1, 0, 'center', 0, 160, 60, ''),
  soHD: t => para(t, 22, C.h2, 1, 1, 'center', 0, 0, 140, ''),
  canCu: t => para('•  ' + t, SZP, C.mute, 0, 1, 'both', 284, 20, 20, ''),
  doan: t => para(t, SZP, C.ink, 0, 0, 'both', 0, 40, 40, ''),
  doanDinhSau: t => para(t, SZP, C.ink, 0, 0, 'both', 0, 40, 40, '').replace('<w:pPr>', '<w:pPr><w:keepNext/>'),
  muc: t => tieuDe(t, 22, C.h2, 1, 0, '', 0, 200, 70, C.gold),
  muc2: t => tieuDe(t, SZP, C.h3, 1, 0, '', 0, 100, 40, ''),
  gach: ds => ds.map(t => para('•  ' + t, SZP, C.ink, 0, 0, 'both', 284, 30, 30, '')).join(''),
  bangBen,
  hopPhi: t => oneCell(t, C.boxbg, C.ink, SZP, false, '', C.gold),
  oKy,
  ngatTrang: () => '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
  bieuPhi: (m, hd) => phanBieuPhi(m, '', undefined, hd),
  ghiChu: ds => oneCell('**Ghi chú:**<br>' + ds.map(t => '•  ' + t).join('<br>'), C.navy, 'FFFFFF', 21, false, '', ''),
}

/**
 * h: { soHD, ngayLap ('ngày 01 tháng 12 năm 2026'), tuNgay, denNgay ('01/12/2026'), phiThang (số), phiBangChu,
 *      benA: { ten, diaChi, mst, daiDien, chucVu, dienThoai },
 *      soBaoGia?, ngayBaoGia? ('dd/mm/yyyy'), khoanPhi?: ['Dịch vụ kế toán – thuế trọn gói: 3.000.000 đ/tháng', …] — chỉ hợp đồng xuất từ báo giá }
 */
export function noiDungHopDong(h, V) {
  const a = h.benA || {}
  const v = s => (s && String(s).trim()) || TRONG
  let b = ''
  b += V.dai2(BEN_B.ten, SLOGAN, true)
  b += V.tieuDeLon('HỢP ĐỒNG DỊCH VỤ')
  b += V.soHD('Số: ' + v(h.soHD))
  ;[
    'Căn cứ Bộ luật Dân sự số 91/2015/QH13 có hiệu lực thi hành từ ngày 01/01/2017.',
    'Căn cứ Luật Quản lý thuế số 108/2025/QH15 có hiệu lực thi hành từ ngày 01/07/2026.',
    'Căn cứ khả năng và nhu cầu của các bên.',
  ].forEach(t => { b += V.canCu(t) })
  b += V.doan('Hợp đồng dịch vụ Tư vấn thuế (gọi là “Hợp đồng”) này được lập **' + v(h.ngayLap) + '** tại trụ sở của ' + BEN_B.ten + ' và thực hiện bởi các Bên tham gia dưới đây:')

  b += V.bangBen('BÊN A (Bên sử dụng dịch vụ)', [
    ['Tên doanh nghiệp', '**' + v(a.ten).toUpperCase() + '**'], ['Địa chỉ', v(a.diaChi)], ['Mã số thuế', v(a.mst)],
    ['Đại diện', v(a.daiDien) + '   –   Chức vụ: ' + v(a.chucVu)], ['Điện thoại', v(a.dienThoai)],
  ])
  b += V.bangBen('BÊN B (Bên cung cấp dịch vụ)', [
    ['Tên doanh nghiệp', '**' + BEN_B.ten + '**'], ['Địa chỉ', BEN_B.diaChi], ['Mã số thuế', BEN_B.mst],
    ['Tên tài khoản', BEN_B.tenTaiKhoan], ['Tài khoản ngân hàng', BEN_B.nganHang], ['Số tài khoản', '**' + BEN_B.stk + '**'],
    ['Đại diện', BEN_B.daiDien + '   –   Chức vụ: ' + BEN_B.chucVu], ['Điện thoại', BEN_B.dienThoai],
  ])
  b += V.doan('Bên A và Bên B có thể được gọi là “các Bên”. Sau khi thoả thuận, các Bên nhất trí ký Hợp đồng này gồm các điều khoản sau:')

  b += V.muc('Điều 1: Dịch vụ')
  b += V.doan('Bên B đồng ý cung cấp cho Bên A “Dịch vụ thực hiện tư vấn thuế chuyên nghiệp” từ ngày **' + v(h.tuNgay) + '** đến ngày **' + v(h.denNgay) + '** theo phạm vi công việc được quy định cụ thể như sau:')
  b += V.gach([
    'Thực hiện dịch vụ tư vấn thuế theo quy định của Luật Quản lý thuế và niên giám thuế.',
    'Thực hiện các dịch vụ tư vấn kê khai thuế, quyết toán thuế cho Bên A đúng thời gian quy định.',
    'Hạch toán, ghi sổ kế toán và lập Báo cáo tài chính năm dựa trên chứng từ, thông tin do Bên A cung cấp.',
    'Bên A ủy quyền cho Bên B làm việc và giải trình với cơ quan thuế trên cơ sở đã trình bày trước với Bên A.',
    'Trình bày, tư vấn về thuế trong quá trình thực hiện dịch vụ.',
    'Thực hiện các báo cáo đối với cơ quan thống kê.',
    'Bàn giao sổ, file mềm kế toán theo quy định của Bộ Tài chính.',
    'Thực hiện các thủ tục BHXH, BHYT, BHTN: báo tăng, báo giảm, điều chỉnh, hồ sơ chế độ và giải trình với cơ quan BHXH (khi Bên A sử dụng dịch vụ hành chính nhân sự – BHXH).',
  ])

  b += V.muc('Điều 2: Thời hạn hợp đồng')
  b += V.doan('Hợp đồng có hiệu lực từ **' + v(h.tuNgay) + '** đến hết **' + v(h.denNgay) + '**. Trong trường hợp hết hạn Hợp đồng mà các Bên không có thỏa thuận nào khác thì Hợp đồng đương nhiên gia hạn thêm một kỳ hạn tiếp theo, hai bên sẽ ký phụ lục gia hạn thời gian của hợp đồng. Trong trường hợp một Bên muốn chấm dứt hợp đồng trước hạn thì phải báo trước cho Bên kia bằng văn bản thời gian tối thiểu là 02 tháng và phải hoàn thành các nghĩa vụ và trách nhiệm được quy định tại Hợp đồng này.')

  b += V.muc('Điều 3: Giao nhận chứng từ và báo cáo')
  b += V.muc2('3.1. Chứng từ Bên A giao cho Bên B')
  b += V.gach([
    'Hàng tháng chậm nhất vào ngày 05, Bên A cung cấp hồ sơ, chứng từ cho Bên B.',
    'Dựa trên phần dữ liệu Bên A cung cấp, Bên B sẽ xử lý và tiến hành làm các công việc được quy định tại Điều 1.',
  ])
  b += V.muc2('3.2. Báo cáo Bên B giao cho Bên A')
  b += V.gach([
    'Báo cáo thuế hàng tháng: chậm nhất là ngày 20 tháng kế tiếp, trừ trường hợp Bên A bàn giao hồ sơ trễ so với quy định tại điểm 3.1 của điều này.',
    'Báo cáo thuế hàng quý: chậm nhất là ngày 30 của tháng kế tiếp, trừ trường hợp Bên A bàn giao hồ sơ trễ so với quy định tại điểm 3.1 của điều này.',
    'Thời gian nộp các báo cáo thuế, báo cáo khác cho cơ quan quản lý nhà nước / cơ quan thuế không được muộn hơn thời hạn cuối cùng phải nộp theo quy định của pháp luật.',
  ])

  b += V.muc('Điều 4: Phí dịch vụ và phương thức thanh toán')
  b += V.muc2('4.1. Phí dịch vụ')
  const tien = Number(h.phiThang) > 0 ? Number(h.phiThang).toLocaleString('vi-VN') + ' đ/tháng' : TRONG + ' đ/tháng'
  const coKhoan = !!(h.khoanPhi && h.khoanPhi.length)
  // Báo giá chỉ có khoản thu một lần / mỗi năm (không phí tháng): khung phí trỏ xuống danh sách khoản phí thay vì để trống
  b += V.hopPhi(coKhoan && !(Number(h.phiThang) > 0)
    ? 'Phí dịch vụ theo các khoản trong **Báo giá số ' + v(h.soBaoGia) + '** (liệt kê dưới đây).'
    : 'Phí dịch vụ kế toán – thuế bắt đầu tính từ **' + v(h.tuNgay) + '** là **' + tien + '**<br>Bằng chữ: **' +
      (Number(h.phiThang) > 0 && h.phiBangChu ? h.phiBangChu + '/tháng' : TRONG) + '**')
  // Hợp đồng xuất từ báo giá Phòng Kinh doanh: các khoản theo bảng phí của báo giá (cơ cấu phí tháng, khoản một lần / mỗi năm)
  if (coKhoan) b += V.doan('**Các khoản phí theo Báo giá số ' + v(h.soBaoGia) + ':**') + V.gach(h.khoanPhi)
  const ngan = '……'
  b += V.gach([
    'Doanh nghiệp mới thành lập: phí áp dụng lần lượt theo giai đoạn, không cộng dồn – chưa phát sinh doanh thu **1.000.000 đ/tháng**; tháng đầu tiên phát sinh doanh thu **3.000.000 đ** (chỉ áp dụng cho tháng đó); từ tháng thứ hai phát sinh doanh thu áp dụng mức phí nêu trên.',
    'Phí dịch vụ kế toán – thuế đã bao gồm lập Báo cáo tài chính và quyết toán thuế năm.',
    'Các mức phí trên được áp dụng theo Báo giá số **' + ((h.soBaoGia && String(h.soBaoGia).trim()) || ngan) + '** ngày **' + ((h.ngayBaoGia && String(h.ngayBaoGia).trim()) || ngan) + '** đã được Bên A chấp thuận. Biểu phí tại Phụ lục 01 áp dụng cho các dịch vụ phát sinh ngoài phạm vi Điều 1 và làm căn cứ điều chỉnh phí khi khối lượng chứng từ thực tế thay đổi đáng kể.',
    'Phí dịch vụ hành chính nhân sự – BHXH (nếu Bên A sử dụng) và các khoản phí phát sinh tùy trường hợp áp dụng theo Báo giá; khoản chưa có trong Báo giá tính theo Phụ lục 01 đính kèm.',
    'Phí phần mềm kế toán, chữ ký số, hóa đơn điện tử do Bên A thanh toán trực tiếp cho nhà cung cấp, không thuộc phí dịch vụ của Hợp đồng này.',
    'Phí dịch vụ giải trình thanh tra, kiểm tra quyết toán thuế tối thiểu 01 tháng phí dịch vụ/năm.',
    'Trong quá trình thực hiện, hai bên đều có quyền đề nghị thay đổi (giảm/tăng) phí dịch vụ tuỳ thuộc vào mức độ hoạt động của Bên A, lạm phát kinh tế xã hội…; Bên B sẽ thông báo bằng văn bản với Bên A trước một tháng nếu có sự thay đổi và ngược lại.',
    'Phí trên chưa bao gồm thuế GTGT.',
  ])
  b += V.muc2('4.2. Phương thức thanh toán')
  b += V.doan('Bên A thanh toán cho Bên B bằng đồng Việt Nam bằng hình thức chuyển khoản đầu mỗi tháng, trước ngày 05 của tháng tiếp theo hoặc khi nhận được đề nghị thanh toán của Bên B.')

  b += V.muc('Điều 5: Trách nhiệm của mỗi Bên')
  b += V.muc2('5.1. Trách nhiệm của Bên A')
  b += V.gach([
    'Đảm bảo cung cấp kịp thời, đầy đủ cho Bên B các thông tin cần thiết, liên quan đến việc thực hiện dịch vụ theo yêu cầu của Bên B.',
    'Cử nhân viên của Bên A phối hợp với Bên B và tạo điều kiện thuận lợi để Bên B có thể xem xét và thu thập các thông tin cần thiết cho việc thực hiện dịch vụ.',
    'Chịu hoàn toàn trách nhiệm về tính pháp lý của chứng từ mà Bên A cung cấp liên quan đến việc thực hiện dịch vụ.',
    'Chịu phạt 02 tháng phí dịch vụ kê khai thuế nếu vi phạm về thời gian báo trước, thanh lý hợp đồng trước hạn, vi phạm về thời hạn thanh toán.',
    'Bên A ủy quyền cho Bên B làm việc và giải trình với cơ quan thuế trên cơ sở đã trình bày trước với Bên A.',
  ])
  b += V.muc2('5.2. Trách nhiệm của Bên B')
  b += V.gach([
    'Bên B đảm bảo cung cấp dịch vụ theo đúng phạm vi công việc quy định tại Điều 1.',
    'Thực hiện công việc theo như kế hoạch và theo đúng các nguyên tắc độc lập, khách quan và bảo mật.',
    'Cử nhân viên và chuyên viên có năng lực, kinh nghiệm thực hiện công việc.',
    'Đảm bảo cơ sở vật chất được bố trí để thực hiện những dịch vụ.',
    'Thay mặt Bên A được toàn quyền làm việc và giải trình với cơ quan thuế trên cơ sở đã trình bày trước với Bên A.',
    'Bên B chịu trách nhiệm đối với các khoản phạt vi phạm hành chính, chậm trễ thực hiện được xác định lỗi do Bên B, tối đa không quá 03 tháng phí dịch vụ.',
  ])

  b += V.muc('Điều 6: Cam kết các bên')
  b += V.doan('Các Bên tham gia Hợp đồng cam kết thực hiện tất cả các điều khoản của Hợp đồng. Trong quá trình thực hiện Hợp đồng mỗi Bên phải thông báo cho Bên kia kịp thời những vướng mắc cản trở việc thực hiện thành công Hợp đồng này để Bên kia cùng thảo luận và tìm biện pháp giải quyết. Thông tin trao đổi sẽ được thực hiện trên văn bản, fax và email gửi đến địa chỉ đã nêu ở trên của mỗi Bên.')

  b += V.muc('Điều 7: Bảo mật thông tin')
  b += V.doan('Dựa trên những điều khoản trên Hợp đồng và thời hạn chấm dứt hay kết thúc Hợp đồng bởi bất kỳ lý do gì, Bên B và nhân viên Bên B:')
  b += V.gach([
    'Không được tiết lộ cho bất cứ Bên thứ 3 kể cả cơ quan có thẩm quyền bất kỳ thông tin nào của Bên A, không giới hạn những thông tin bảo mật, nguyên vật liệu, tài liệu liên quan đến hoạt động kinh doanh, tài chính hay bất kỳ chế độ phúc lợi nào của Bên A hoặc các Công ty con hay Công ty liên quan đến Bên A nếu không được sự đồng ý của Bên A.',
    'Không sử dụng những thông tin bí mật cho mục đích khác ngoài những nghĩa vụ được thể hiện trong Hợp đồng này.',
    'Trong trường hợp Bên B phải cung cấp thông tin mật theo quyết định, yêu cầu của cơ quan chức năng Việt Nam, Bên B phải thông báo cho Bên A trong thời gian sớm nhất, nhưng không thể chậm hơn 05 ngày làm việc kể từ ngày nhận được yêu cầu của cơ quan chức năng Việt Nam.',
  ])

  b += V.muc('Điều 8: Mâu thuẫn lợi ích')
  b += V.doan('Bên B bảo đảm không thực hiện bất kỳ hành vi nào gây nguy hại hoặc mâu thuẫn với những lợi ích của Bên A.')

  b += V.muc('Điều 9: Điều khoản chung')
  ;[
    '9.1. Hợp đồng có hiệu lực kể từ ngày ký; Điều 7 và Điều 8 vẫn duy trì hiệu lực sau khi Hợp đồng chấm dứt.',
    '9.2. Hợp đồng sẽ được thanh lý sau khi các Bên thực hiện đầy đủ những lời cam kết được ghi rõ trong Hợp đồng.',
    '9.3. Nếu không có giải pháp sau khi thương lượng, các tranh chấp phát sinh liên quan đến Hợp đồng này sẽ giải quyết tại Trung tâm Trọng tài Việt Nam tại TP. Hồ Chí Minh theo quy tắc tố tụng trọng tài của Trung tâm này. Phán quyết của trọng tài là chung thẩm và có hiệu lực thi hành đối với tất cả các Bên. Bên thua kiện sẽ phải trả chi phí cho trọng tài.',
    '9.4. Hợp đồng này được lập thành 02 bản tiếng Việt có giá trị pháp lý như nhau, mỗi bản có ' + ngan + ' trang, mỗi bên giữ 01 bản.',
  ].forEach((t, i, ds) => { b += i < ds.length - 1 ? V.doan(t) : V.doanDinhSau(t) })   // ô ký không đứng trơ một trang
  b += V.oKy(a.daiDien ? String(a.daiDien).toUpperCase() : '')

  // ── Phụ lục 01: biểu phí hiện hành ──
  b += V.ngatTrang()
  b += V.dai2('PHỤ LỤC SỐ 01', 'Kèm theo Hợp đồng dịch vụ số ' + v(h.soHD))
  b += V.doan('Biểu phí dịch vụ thực hiện các thủ tục thuế, tư vấn thuế và thủ tục về hành chính nhân sự cụ thể như sau:')
  b += V.bieuPhi('1', true)
  // Ghi chú: bỏ dòng MISA (đã có bảng 1.5) và dòng "phí cố định 01 năm / thanh toán" (đã nằm ở Điều 4) — ô ký phụ lục vừa trang
  const ghiChu = noteLines({ wantHcns: true }).filter(t => !/^Phí phần mềm|^Phí được cố định/.test(t))
    .map(t => t.replace('Ngân hàng Nhà nước là 2.000.000 đ', 'Ngân hàng Nhà nước là 3.000.000 đ'))   // mẫu MB05 anh sửa 03/12/2026
  b += V.ghiChu(ghiChu)
  b += V.oKy(a.daiDien ? String(a.daiDien).toUpperCase() : '')
  return b
}

export function buildContractDocumentXml(h) {
  const b = noiDungHopDong(h, VE_HD_WORD)
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">' +
    '<w:body>' + b + SECTPR_HD + '</w:body></w:document>'
}

// Khổ A4 (hợp đồng in giấy A4); lề trái 2,54 cm, vùng chữ 9.360 twip = đúng bề rộng các bảng dựng chung
const SECTPR_HD = '<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/>' +
  '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1000" w:right="1106" w:bottom="1000" w:left="1440" w:header="560" w:footer="500" w:gutter="0"/>' +
  '<w:cols w:space="720"/></w:sectPr>'

export function buildContractDocx(h) { return dongGoi(buildContractDocumentXml(h), MA_HD + ' – HỢP ĐỒNG DỊCH VỤ') }
