// Cầu nối tới bộ báo phí của công ty (baogia-tnt/bridge.py → app/quote_service.py + word/build_quote.py, giữ nguyên bản gốc).
// Cần Python 3 + python-docx.
import { spawn } from 'node:child_process'
import path from 'node:path'

const PY = process.env.PYTHON || (process.platform === 'win32' ? 'python' : 'python3')

export function goiBridge(lenh, payload) {
  return new Promise(resolve => {
    const p = spawn(PY, ['-X', 'utf8', 'bridge.py', lenh], { cwd: path.join(process.cwd(), 'baogia-tnt'), env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } })
    let so = '', se = ''
    const t = setTimeout(() => { p.kill(); resolve({ loi: 'Bộ báo phí chạy quá lâu' }) }, 60000)
    p.stdout.on('data', c => { so += c }); p.stderr.on('data', c => { se += c })
    p.on('error', () => { clearTimeout(t); resolve({ loi: 'Không chạy được Python — đã cài Python 3 và python-docx chưa?' }) })
    p.on('close', code => {
      clearTimeout(t)
      if (code !== 0) return resolve({ loi: (se || so || 'Bộ báo phí lỗi').trim().split('\n').slice(-2).join(' ') })
      try { resolve(JSON.parse(so)) } catch { resolve({ loi: 'Bộ báo phí trả kết quả không đọc được' }) }
    })
    p.stdin.end(JSON.stringify(payload || {}))
  })
}

const rong = v => v === '' || v === null || v === undefined || (Array.isArray(v) && !v.length)
// Dữ liệu gửi bộ báo phí = thông tin khách (Bước 2) + câu hỏi riêng của từng khuôn (survey.bp.data) + số liệu Khuôn 3 lấy từ phiếu khảo sát.
export function duLieuBp(s, extra = {}) {
  const bp = s.bp || { form: 'k3_ketoan', data: {} }
  const d = { ...(bp.data || {}) }
  for (const k of Object.keys(d)) if (rong(d[k])) delete d[k]
  d.customer_name = s.company || ''; d.mst = s.mst || ''; d.contact = s.contact || ''; d.phone = s.phone || ''
  if (bp.form === 'lk' && !d.lk_service) d.lk_service = 'GTH1'   // ô chọn hiện sẵn Giải thể
  if (bp.form === 'k3_ketoan') {
    Object.assign(d, {
      sector: String(s.sector || 'tm').toUpperCase(), invoices: String(Number(s.invIn || 0) + Number(s.invOut || 0)),
      revenue: String(Math.round(Number(s.revenueYear) || 0)), employees: String(Number(s.laborBh) || 0),
      banks: String(Math.max(1, Number(s.banks) || 1)), warehouses: String(Math.max(1, Number(s.warehouses) || 1)),
      fdi: !!s.fdi, xnk: !!(s.xnk || s.customs), fx: !!s.fx, related: !!s.related, incentive: !!s.incentive,
    })
    if (Number(s.invBac) > 0) d.inv_bac = String(s.invBac)
    if (Number(s.revBac) > 0) d.rev_bac = String(s.revBac)
  }
  return { ...d, ...extra }
}

// Tính lại kết quả khuôn (không phải Khuôn 3) ở máy chủ trước khi lưu — không tin số trình duyệt gửi lên.
export async function lamMoiBp(survey) {
  const bp = survey?.bp
  if (!bp || !bp.form || bp.form === 'k3_ketoan') return
  const kq = await goiBridge('quote', { form: bp.form, data: duLieuBp(survey) })
  bp.result = kq.loi ? { status: 'hoi', hoi: [kq.loi] } : kq
}
