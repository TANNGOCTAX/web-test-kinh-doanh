// BẢNG GIÁ + CÁCH TÍNH PHÍ theo tài liệu của công ty (TL.PT.01 / TL.PT.03 / TL.PT.04), thay cho biểu phí mẫu của app gốc.
// Dữ liệu: lib/baogiaBangGia.json (= webbaogia/data/pricing.json, đổi giá thì sửa file đó, không sửa code).
// Hàm tính phí kế toán hằng tháng port NGUYÊN từ webbaogia/app/fee_engine.py (FeeEngine.acct) — hàm thuần, chạy được cả
// trình duyệt (tính khi gõ) lẫn máy chủ (tính lại lúc lưu). Hình dạng kết quả giữ như computeFees cũ: { lines, optional, basis, monthly, warnings }.
import BG from './baogiaBangGia.json'

const A = BG.accounting
const vnd = n => (n == null || isNaN(n)) ? '—' : Number(n).toLocaleString('vi-VN')
const money = n => vnd(n) + ' đ'
const SECTOR_TNT = { tm: 'TM', sx: 'SX', dv: 'DV' }

export const VAT_RATE = BG.meta.vat_rate

// Dịch vụ chọn thêm (Khuôn 1/2): mọi mã có giá cố định trong bảng giá, trừ mã bảng tra riêng và mã không cho bán lẻ.
const KHONG_CHON = new Set(['KC01', 'KC02', 'CV01', 'CV02', 'GT-CN-DL', 'PP10', 'QT04', 'TNG1', 'TNG2', 'TD09', 'GTH1', 'KPM1', 'BH02'])
export const EXTRA_TNT = Object.entries(BG.services)
  .filter(([code, s]) => !KHONG_CHON.has(code) && typeof s.price === 'number')
  .map(([code, s]) => ({
    k: code, label: code + ' · ' + s.name, fee: s.price, unit: s.unit,
    note: s.extra ? 'chưa gồm phụ phí ' + s.extra.label + ' (' + money(s.extra.each) + ' mỗi đơn vị)' : null,
  }))

function tierOf(value, bands, ambiguous, override, label) {
  if (override) return { bac: Number(override) }
  if (ambiguous.includes(value)) return { loi: label + ' = ' + value + ' trùng mốc giữa hai bậc — chọn bậc ở ô “Bậc…” rồi tính lại (không tự chọn)' }
  for (const [b, lo, hi] of bands) if (value >= lo && (hi == null || value < hi)) return { bac: b }
  return { loi: 'Không xếp được bậc cho ' + label + ' = ' + value }
}

// Phí kế toán – thuế hằng tháng. s: phiếu khảo sát (xem emptySurvey). Gói: s.goi = 1 | 2.
export function computeFeesTnt(s) {
  const out = { lines: [], optional: [], basis: [], monthly: 0, warnings: [], blocked: false }
  const goi = Number(s.goi) === 1 ? 1 : 2
  const sector = SECTOR_TNT[s.sector] || 'TM'
  const invoices = Number(s.invIn || 0) + Number(s.invOut || 0)
  const rev = Number(s.revenueYear || 0) / 1e9
  const emp = Number(s.laborBh || 0)
  const banks = Math.max(1, Number(s.banks || 1)), kho = Math.max(1, Number(s.warehouses || 1))
  const fdi = !!s.fdi, xnk = !!(s.xnk || s.customs), fx = !!s.fx, related = !!s.related, incentive = !!s.incentive

  if (emp > 100) { out.blocked = true; out.warnings.push('Trên 100 lao động: báo giá riêng — chưa tính tự động.') }
  if (s.underInspection) { out.blocked = true; out.warnings.push('Khách đang bị thanh tra/kiểm tra hoặc có kỳ do đơn vị khác làm: chưa báo giá kế toán — rà soát hồ sơ trước.') }
  if (s.transferPricing) { out.blocked = true; out.warnings.push('Phải lập hồ sơ xác định giá giao dịch liên kết: báo giá riêng.') }

  const ti = tierOf(invoices, A.invoice_bands, A.ambiguous_invoice_values, s.invBac, 'Số hóa đơn/tháng')
  const tr = tierOf(rev, A.revenue_bands_ty, A.ambiguous_revenue_values_ty, s.revBac, 'Doanh thu (tỷ đồng)')
  for (const t of [ti, tr]) if (t.loi) out.warnings.push(t.loi)
  if (ti.loi || tr.loi) { out.blocked = true; return out }

  const bac = Math.max(ti.bac, tr.bac)
  const key = goi === 1 ? 'g1' : sector
  let base = goi === 1 ? A.g1[String(bac)] : A.g2[sector][String(Math.min(bac, 7))]
  if (bac === 8) {
    base = (goi === 1 ? A.g1['8'] : base) + Math.max(0, invoices - 2000) * A.bac8_per_invoice_over_2000[key]
    out.warnings.push(A.bac8_note)
  }
  const goiTen = goi === 1 ? 'Gói 1 – kê khai thuế' : 'Gói 2 – kế toán và thuế (' + sector + ')'
  const basisText = goiTen + ': bậc ' + bac + ' (theo hóa đơn: bậc ' + ti.bac + '; theo doanh thu: bậc ' + tr.bac + ', lấy bậc cao hơn).'
  out.basis.push(basisText)
  out.lines.push({ label: 'Dịch vụ kế toán – thuế hằng tháng (' + goiTen + ')', note: 'Phí theo bậc ' + bac, unit: 'tháng', fee: base, key: 'base' })
  out.baseFee = base; out.bac = bac

  if (emp <= 100) {
    let lab = 0
    for (const [lo, hi, v] of A.labor_surcharge) if (emp >= lo && emp <= hi) lab = v
    if (lab) out.lines.push({ label: 'Phụ phí lao động', note: emp + ' người tham gia BHXH', unit: 'tháng', fee: lab, key: 'lao_dong' })
  }
  if (fdi) out.lines.push({ label: 'Phụ phí vốn đầu tư nước ngoài', note: '30% phí gốc theo bậc', unit: 'tháng', fee: Math.round(base * A.fdi_pct_of_base), key: 'fdi' })
  for (const [flag, k2, label] of [[xnk, 'xnk', 'Phụ phí xuất nhập khẩu'], [fx, 'fx', 'Phụ phí giao dịch ngoại tệ'],
    [related, 'related_party', 'Phụ phí giao dịch với công ty liên kết'], [incentive, 'tax_incentive', 'Phụ phí ưu đãi, miễn giảm thuế']]) {
    if (flag) out.lines.push({ label, note: null, unit: 'tháng', fee: A[k2], key: k2 })
  }
  if (banks > 3) out.lines.push({ label: 'Phụ phí tài khoản ngân hàng từ thứ 4', note: (banks - 3) + ' tài khoản', unit: 'tháng', fee: (banks - 3) * A.bank_account_from_4th_each, key: 'bank' })
  if (kho > 1) out.lines.push({ label: 'Phụ phí kho hàng từ thứ 2', note: (kho - 1) + ' kho', unit: 'tháng', fee: (kho - 1) * A.warehouse_from_2nd_each, key: 'kho' })

  // Theo dõi BHXH định kỳ (BH02) — bảng theo số lao động
  const heads = Number(s.hcnsHeads || 0)
  if (s.wantHcns && heads > 0) {
    if (heads > 100) out.warnings.push('Theo dõi BHXH định kỳ trên 100 lao động: báo giá riêng.')
    else { const r = BG.bhxh_monthly.rows.find(([lo, hi]) => heads >= lo && heads <= hi); if (r) out.lines.push({ label: 'Theo dõi BHXH định kỳ', note: heads + ' lao động', unit: 'tháng', fee: r[2], key: 'bhxh' }) }
  }

  out.monthly = out.lines.reduce((a, l) => a + (l.fee || 0), 0)

  // Chuẩn bị và giải trình quyết toán năm: 1 tháng phí, tối thiểu 2.000.000/năm (Gói 2; miễn nếu năm không có doanh thu)
  if (s.wantBctc && goi === 2) {
    out.lines.push({ label: 'Chuẩn bị và giải trình quyết toán năm', note: 'Bằng 01 tháng phí, tối thiểu ' + money(A.settlement_prep_min_per_year), unit: 'năm',
      fee: Math.max(out.monthly, A.settlement_prep_min_per_year), key: 'bctc', yearly: true })
  }

  // Cấp duyệt theo QT.PT 7.3
  const why = []
  if (fdi) why.push('FDI'); if (xnk) why.push('xuất nhập khẩu'); if (related) why.push('giao dịch liên kết'); if (incentive) why.push('ưu đãi thuế')
  if (emp > 100) why.push('trên 100 lao động'); if (out.monthly >= 10000000) why.push('từ 10 triệu/tháng')
  out.basis.push(why.length ? 'Cấp duyệt 3 (Phó Giám đốc): ' + why.join(', ') + '.' : 'Cấp duyệt 2 (Trưởng phòng Phát triển): kế toán – thuế dưới 10 triệu/tháng.')
  out.approvalLevel = why.length ? 3 : 2

  if (invoices <= 0 && rev <= 0) out.warnings.push('Chưa có số hóa đơn và doanh thu nên phí đang tính theo bậc 1. Hỏi khách rồi nhập trước khi gửi báo phí.')
  ;(s.extras || []).forEach(k => {
    const x = EXTRA_TNT.find(e => e.k === k)
    if (x) out.optional.push({ label: x.label, unit: x.unit, fee: x.fee, note: x.note, negotiable: false, toMisa: false })
  })
  return out
}

// ───────── Các khuôn báo phí khác (Khuôn 1, 2, 2-LK, Sổ sách, Thành lập, Tạm ngưng) ─────────
// Tính bằng bộ báo phí gốc của công ty (baogia-tnt/app/quote_service.py, gọi qua cầu nối Python); kết quả lưu trong survey.bp.result.
export const KHUON = {
  k3_ketoan: 'Khuôn 3 — kế toán, thuế hằng tháng (so sánh Gói 1/Gói 2)',
  k1: 'Khuôn 1 — một dịch vụ, một mức phí',
  k2: 'Khuôn 2 — nhiều dịch vụ trong một báo phí',
  lk: 'Khuôn 2-LK — báo phí liên kết 3 tầng',
  sosach: 'Báo phí dịch vụ sổ sách',
  tamngung: 'Báo phí dịch vụ tạm ngưng',
  thanhlap: 'Báo phí dịch vụ thành lập doanh nghiệp',
}
export function cleanBp(bp) {
  if (!bp || typeof bp !== 'object' || !KHUON[bp.form]) return null
  try { const o = JSON.parse(JSON.stringify({ form: bp.form, data: bp.data || {}, result: bp.result || null })); return JSON.stringify(o).length > 60000 ? null : o } catch { return null }
}
const GOI_TL = { CO_BAN: 'Gói Cơ bản', KHOI_NGHIEP: 'Gói Khởi nghiệp', DOC_LAP: 'Gói Độc lập' }
function feesFromBp(bp) {
  const out = { lines: [], optional: [], basis: [], monthly: 0, warnings: [], blocked: false }
  const r = bp.result, d = bp.data || {}
  if (!r) { out.blocked = true; out.warnings.push('Đang chờ tính phí theo bảng giá — điền đủ thông tin ở Bước 3.'); return out }
  if (r.status !== 'ok') { out.blocked = true; out.warnings.push(...(r.hoi || ['Chưa tính được phí'])); return out }
  const sm = r.summary || {}, q = r.quote || {}
  const add = (label, fee, note) => out.lines.push({ label, note: note || null, unit: 'lần', fee: Number(fee) || 0, once: true })
  if (bp.form === 'k1' || bp.form === 'k2') (sm.lines || []).forEach(l => add(l.name, l.sau_giam, l.giam ? 'đã giảm ' + money(l.giam) : null))
  else if (bp.form === 'lk') {
    const ph = q.lk?.service_phrase || 'dịch vụ khởi phát'
    add('Tầng 1 · ' + ph, sm.tang1); add('Tầng 2 · làm việc với cơ quan thuế', sm.tang2)
    if (sm.tang3) add('Tầng 3 · sổ sách kế toán (cấp độ ' + q.lk?.tier3_level + ')', sm.tang3)
  } else if (bp.form === 'sosach') {
    const c = String(d.chon_cap || '')
    if (sm.cap_do?.[c]) add('Dịch vụ sổ sách — cấp độ ' + c, sm.cap_do[c].phi, 'tính trên ' + (sm.cap_do[c].co_so || ''))
    else out.warnings.push('Chọn cấp độ sổ sách khách đồng ý (1, 2 hoặc 3) để tính vào doanh số.')
  } else if (bp.form === 'thanhlap') {
    const g = String(d.chon_goi || '')
    if (sm.goi?.[g]) { add('Thành lập doanh nghiệp — ' + (GOI_TL[g] || g), sm.goi[g]); if (d.rush) add('Dịch vụ nhanh 05–07 ngày làm việc', sm.nhanh) }
    else out.warnings.push('Chọn gói thành lập khách đồng ý để tính vào doanh số.')
  } else if (bp.form === 'tamngung') add('Dịch vụ tạm ngưng (TNG1)', sm.tam_ngung && Math.round(sm.tam_ngung))
  out.warnings.push(...(r.warnings || []))
  if (r.approval) out.basis.push('Cấp duyệt ' + r.approval.level + ' (' + r.approval.approver + '): ' + (r.approval.why || []).join('; ') + '.')
  out.approvalLevel = r.approval?.level
  out.tongText = r.tong_text
  return out
}
// Điểm vào tính phí duy nhất: Khuôn 3 tính ngay trên trình duyệt (bảng giá gốc), các khuôn khác lấy kết quả bộ báo phí đã lưu.
export function computeFeesBaoPhi(s) {
  const bp = s.bp
  if (bp && bp.form && bp.form !== 'k3_ketoan') return feesFromBp(bp)
  const d = bp?.data || {}
  return computeFeesTnt({ ...s, underInspection: !!(d.under_inspection || d.other_unit_periods) })
}
