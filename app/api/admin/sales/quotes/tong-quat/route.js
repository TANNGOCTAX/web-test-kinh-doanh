import { requireSales } from '@/lib/salesScope'
import { buildGeneralQuoteDocx, generalQuoteFileName } from '@/lib/salesDocx'

// POST — báo giá TỔNG QUÁT (biểu phí mọi loại hình, không cần phiếu khảo sát), anh yêu cầu 02/12/2026.
// Không lưu, không đánh số, không nộp Drive: chỉ dựng file Word theo biểu phí hiện hành để gửi khách hỏi giá chung.
export async function POST() {
  const auth = await requireSales()
  if (!auth.ok) return Response.json({ error: auth.error }, { status: auth.status })
  const homNay = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)   // giờ VN (Vercel chạy UTC)
  const bytes = buildGeneralQuoteDocx({ quoteDate: homNay })
  return Response.json({ fileName: generalQuoteFileName(homNay), base64: Buffer.from(bytes).toString('base64') })
}
