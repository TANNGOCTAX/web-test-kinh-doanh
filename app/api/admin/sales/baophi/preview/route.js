import { requireSales } from '@/lib/salesScope'
import { goiBridge, duLieuBp } from '@/lib/baogiaPython'

// POST { survey, quote_no, quote_date } → HTML xem trước đúng biểu mẫu báo phí (file Word) sẽ gửi khách
export async function POST(request) {
  const auth = await requireSales()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const b = await request.json().catch(() => ({}))
  const s = b.survey || {}
  const bp = s.bp || { form: 'k3_ketoan', data: {} }
  const data = duLieuBp({ ...s, bp }, { so_bao_phi: bp.data?.so_bao_phi || String(b.quote_no || ''), ngay_phat_hanh: bp.data?.ngay_phat_hanh || b.quote_date || undefined })
  if (b.export) {   // tải file Word ngay từ số liệu đang nhập (không cần lưu trước)
    const x = await goiBridge('export', { form: bp.form, data })
    if (x.loi) return Response.json({ error: x.loi }, { status: 500 })
    if (x.status !== 'ok') return Response.json({ error: 'Chưa xuất được báo phí: ' + (x.hoi || []).join(' · ') }, { status: 400 })
    return Response.json({ fileName: x.file_name, base64: x.file_b64 })
  }
  const kq = await goiBridge('preview', { form: bp.form, data })
  if (kq.loi) return Response.json({ error: kq.loi }, { status: 500 })
  return Response.json(kq)
}
