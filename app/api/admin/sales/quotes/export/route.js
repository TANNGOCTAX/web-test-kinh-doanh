import { requireSales, canEditQuote } from '@/lib/salesScope'
import { canExportPrice } from '@/lib/salesPricing'
import { goiBridge, duLieuBp } from '@/lib/baogiaPython'
import { promises as fs } from 'node:fs'
import path from 'node:path'

// POST { id } — dựng file BÁO PHÍ Word theo biểu mẫu của công ty (TEMPLETE, module baogia-tnt/word) từ bản ghi ĐÃ LƯU.
//  Khuôn do người lập chọn ở Bước 3 (survey.bp.form); mặc định Khuôn 3 kế toán. Tính phí + dựng Word đều bằng bộ báo phí gốc của công ty.
// Quyền và điều kiện duyệt giữ như app gốc: chỉ báo giá ĐÃ DUYỆT mới xuất được.
export async function POST(request) {
  const auth = await requireSales()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const admin = auth.admin
  const b = await request.json().catch(() => ({}))
  const { data: q } = await admin.from('sales_quotes').select('*').eq('id', b.id).eq('is_deleted', false).maybeSingle()
  if (!q) return Response.json({ error: 'Không tìm thấy báo giá' }, { status: 404 })
  const { data: lead } = q.lead_id ? await admin.from('sales_leads').select('id, assigned_to').eq('id', q.lead_id).maybeSingle() : { data: null }
  if (!canEditQuote(auth, q, lead) && !auth.perms.approve) return Response.json({ error: 'Báo giá do người khác lập — nhờ người lập xuất file' }, { status: 403 })
  if (!canExportPrice(q.price_status)) {
    return Response.json({ error: q.price_status === 'rejected' ? 'Báo giá bị từ chối — sửa lại rồi Lưu để gửi duyệt lại' : 'Báo giá đang chờ quản trị duyệt — chưa xuất file gửi khách được' }, { status: 400 })
  }

  const s = q.survey || {}
  const bp = s.bp || { form: 'k3_ketoan', data: {} }
  const data = duLieuBp({ ...s, bp }, {
    so_bao_phi: bp.data?.so_bao_phi || String(q.quote_no || ''),
    ngay_phat_hanh: bp.data?.ngay_phat_hanh || q.quote_date,
  })
  const kq = await goiBridge('export', { form: bp.form, data })
  if (kq.loi) return Response.json({ error: kq.loi }, { status: 500 })
  if (kq.status !== 'ok') return Response.json({ error: 'Chưa xuất được báo phí: ' + (kq.hoi || []).join(' · ') }, { status: 400 })
  // Lưu thêm 1 bản vào thư mục bao-phi-xuat của web để dễ tìm (ngoài file tải về trình duyệt)
  const thuMuc = path.join(process.cwd(), 'bao-phi-xuat')
  await fs.mkdir(thuMuc, { recursive: true }).catch(() => {})
  await fs.writeFile(path.join(thuMuc, kq.file_name), Buffer.from(kq.file_b64, 'base64')).catch(() => {})
  const canh = [...(kq.warnings || []), ...(kq.export_warnings || [])].join(' · ')
  return Response.json({ fileName: kq.file_name, base64: kq.file_b64, drive: { ok: false, warning: 'Bản sao lưu tại thư mục bao-phi-xuat của web' + (canh ? ' · ' + canh : '') } })
}
