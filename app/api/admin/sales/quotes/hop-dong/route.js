import { requireSales, canEditQuote } from '@/lib/salesScope'
import { canExportPrice } from '@/lib/salesPricing'
import { fileQuoteToDrive } from '@/lib/salesFiling'
import { hopDongTuBaoGia, duocXuatHopDong, contractFileName } from '@/lib/salesHopDong'
import { buildContractDocx } from '@/lib/hopDongDocx'
import { buildContractHtml } from '@/lib/hopDongHtml'
import { THUONG_HIEU } from '@/lib/thuongHieu'

// Hợp đồng xuất từ báo giá (anh yêu cầu 03/12/2026). Điều kiện: báo giá đã xuất được (đã duyệt / đúng biểu phí) và khách
// đã tới bước "Chốt báo giá" trở đi. Số liệu (bên A, phí tháng, các khoản phí) lấy từ bản ghi ĐÃ LƯU — không tin trình duyệt.
//   POST { id }  → file Word (base64) + nộp vào thư mục Drive của báo giá. Nút PDF cũng gọi POST trước để lưu file.
//   GET  ?id=    → trang in (In / Lưu PDF).
const homNayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)   // Vercel chạy UTC

async function napBaoGia(auth, id) {
  if (!THUONG_HIEU.batHopDong) return { loi: 'Chức năng hợp đồng đang tắt — điền đủ thông tin pháp lý rồi bật batHopDong trong lib/thuongHieu.js', status: 501 }
  const admin = auth.admin
  const { data: q } = await admin.from('sales_quotes').select('*').eq('id', id).eq('is_deleted', false).maybeSingle()
  if (!q) return { loi: 'Không tìm thấy báo giá', status: 404 }
  const { data: lead } = q.lead_id ? await admin.from('sales_leads').select('id, assigned_to, stage').eq('id', q.lead_id).maybeSingle() : { data: null }
  if (!canEditQuote(auth, q, lead) && !auth.perms.approve) return { loi: 'Báo giá do người khác lập — nhờ người lập xuất hợp đồng', status: 403 }
  if (!canExportPrice(q.price_status)) return { loi: 'Báo giá chưa được duyệt — chưa xuất hợp đồng được', status: 400 }
  if (!duocXuatHopDong(q, lead?.stage)) return { loi: 'Chuyển tình trạng khách sang “Chốt báo giá” rồi mới xuất hợp đồng', status: 400 }
  let items = []
  try {
    const { data } = await admin.from('sales_quote_items').select('sort_order, service, billing, amount, months, start_month, to_savitax, note')
      .eq('quote_id', q.id).order('sort_order')
    items = data || []
  } catch (_) { items = [] }
  return { q, duLieu: hopDongTuBaoGia(q, items, homNayVN()) }
}

export async function POST(request) {
  const auth = await requireSales()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const b = await request.json().catch(() => ({}))
  const r = await napBaoGia(auth, b.id)
  if (r.loi) return Response.json({ error: r.loi }, { status: r.status })
  const bytes = buildContractDocx(r.duLieu)
  const ngay = homNayVN()
  const drive = await fileQuoteToDrive(auth.admin, { ...r.q, ngay_hop_dong: ngay }, 'contract', bytes)
  return Response.json({
    fileName: contractFileName(ngay, r.q.company_name),
    base64: b.chiLuu ? null : Buffer.from(bytes).toString('base64'),
    drive,
  })
}

export async function GET(request) {
  const auth = await requireSales()
  if (!auth.ok) return new Response(auth.error, { status: auth.status })
  const r = await napBaoGia(auth, new URL(request.url).searchParams.get('id'))
  if (r.loi) return new Response(r.loi, { status: r.status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  return new Response(buildContractHtml(r.duLieu), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
