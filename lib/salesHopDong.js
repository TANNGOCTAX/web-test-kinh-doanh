// Hợp đồng xuất từ BÁO GIÁ Phòng Kinh doanh (anh yêu cầu 03/12/2026): báo giá đã xuất được (đã duyệt) + khách đã "Chốt báo
// giá" → nút Hợp đồng Word / PDF ở trang Báo giá, file Word tự nộp vào thư mục Drive của báo giá. Hàm THUẦN — route
// app/api/admin/sales/quotes/hop-dong gọi; bộ kiểm scripts/test-hop-dong-docx.mjs.
import { amountInWords } from './numberToWords.js'
import { contractEndDate, contractNumber, viFullDate, viShortDate } from './contractDates.js'
import { lineTotal, totalsFromItems } from './salesItems.js'
import { printedMonthlyLines } from './salesDocx.js'
import { money } from './salesPricing.js'
import { maBieuMau } from './thuongHieu.js'

// Từ bước "Chốt báo giá" trở đi mới xuất hợp đồng (Gửi hợp đồng, Chốt hợp đồng vẫn xuất lại được)
export const BUOC_XUAT_HD = ['chot_bao_gia', 'gui_hd', 'chot']
export function duocXuatHopDong(quote, leadStage) {
  if (leadStage === 'that_bai') return false
  return BUOC_XUAT_HD.includes(leadStage) || ['sent', 'signed'].includes(quote?.contract_status)
}

const NHAN = { monthly: '/tháng', once: ' (thu một lần)', yearly: '/năm', multi: ' (thu một lần)' }

// q: bản ghi sales_quotes; items: sales_quote_items; homNay: 'YYYY-MM-DD' giờ VN
export function hopDongTuBaoGia(q, items, homNay) {
  const ds = items || []
  const s = q.survey || {}
  // Ngày bắt đầu: tháng bắt đầu thu sớm nhất của khoản phí tháng; chưa tách dòng thì lấy ngày lập hợp đồng
  const thangDau = ds.filter(it => it.billing === 'monthly' && /^\d{4}-\d{2}/.test(it.start_month || '')).map(it => it.start_month.slice(0, 7)).sort()[0]
  const batDau = thangDau ? thangDau + '-01' : homNay
  const tt = ds.length ? totalsFromItems(ds) : null
  const phiThang = tt ? tt.monthly + tt.other.monthly : Math.round(Number(q.monthly_final) || 0)

  let khoanPhi = []
  if (ds.length) {
    khoanPhi = ds.map(it => {
      const ghi = [it.note, it.to_savitax === false ? 'thanh toán trực tiếp cho nhà cung cấp' : null,
        it.billing === 'multi' ? money(it.amount) + ' × ' + (it.months || 1) + ' tháng' : null].filter(Boolean).join('; ')
      return it.service + (ghi ? ' (' + ghi + ')' : '') + ': **' + (Number(it.amount) > 0 ? money(lineTotal(it)) + NHAN[it.billing] : 'Thỏa thuận') + '**'
    })
  } else {
    const dong = printedMonthlyLines(q.fees, phiThang)
    if (dong.length > 1) khoanPhi = dong.map(l => l.label + ': **' + money(l.fee) + '/tháng**')
  }

  return {
    soHD: contractNumber(batDau, q.tax_code || ''),
    ngayLap: viFullDate(homNay),
    tuNgay: viShortDate(batDau),
    denNgay: viShortDate(contractEndDate(batDau)),
    phiThang,
    phiBangChu: amountInWords(phiThang),
    soBaoGia: q.quote_no,
    ngayBaoGia: q.quote_date ? viShortDate(String(q.quote_date).slice(0, 10)) : '',
    khoanPhi,
    benA: { ten: q.company_name || s.company || '', diaChi: s.address || '', mst: q.tax_code || s.mst || '', daiDien: '', dienThoai: s.phone || '' },
  }
}

// <tiền tố>.MB05.HỢP ĐỒNG_Tên công ty_DD.MM.YYYY.docx (cùng quy ước tên file báo giá / khảo sát)
export function contractFileName(ngay, company) {
  const [y, m, d] = String(ngay || '').split('-')
  return maBieuMau('MB05') + '.HỢP ĐỒNG_' + String(company || 'KHACH HANG').replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) + '_' + d + '.' + m + '.' + y + '.docx'
}
