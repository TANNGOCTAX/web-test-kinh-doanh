import { requireSales } from '@/lib/salesScope'
import { goiBridge, duLieuBp } from '@/lib/baogiaPython'

let catalog = null
// GET → danh sách khuôn + dịch vụ chọn được (từ bảng giá của công ty)
export async function GET() {
  const auth = await requireSales()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  if (!catalog) { const r = await goiBridge('catalog'); if (r.loi) return Response.json({ error: r.loi }, { status: 500 }); catalog = r }
  return Response.json(catalog)
}
// POST { survey } → tính phí bằng bộ báo phí của công ty (khuôn nằm trong survey.bp.form)
export async function POST(request) {
  const auth = await requireSales()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const b = await request.json().catch(() => ({}))
  const s = b.survey || {}
  if (!s.bp?.form) return Response.json({ error: 'Chưa chọn loại báo phí' }, { status: 400 })
  const kq = await goiBridge('quote', { form: s.bp.form, data: duLieuBp(s) })
  if (kq.loi) return Response.json({ error: kq.loi }, { status: 500 })
  return Response.json(kq)
}
