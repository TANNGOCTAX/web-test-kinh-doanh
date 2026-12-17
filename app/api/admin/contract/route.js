import { createClient } from '@supabase/supabase-js'
import { amountInWords } from '@/lib/numberToWords'
import { contractEndDate, contractNumber, viFullDate, viShortDate } from '@/lib/contractDates'
import { requireLogin } from '@/lib/serverAuth'
import { coTheXemCongTy } from '@/lib/phamViCongTy'
import { buildContractDocx } from '@/lib/hopDongDocx'
import { buildContractHtml } from '@/lib/hopDongHtml'
import { THUONG_HIEU } from '@/lib/thuongHieu'

function getAdmin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
}

// GET /api/admin/contract?clientId=xxx&format=pdf|word — nút "Xuất PDF" / "Tải Word" ở khu Hợp đồng dịch vụ trên thẻ
// công ty (Danh sách công ty, kể cả công ty Trình ký).
// Word và bản in (PDF) cùng mẫu giao diện báo giá MB03, cùng MỘT nội dung (noiDungHopDong trong
// lib/hopDongDocx.js): Word dựng .docx, PDF là trang in HTML (bấm "In / Lưu PDF"). Phụ lục 01 = biểu phí hiện hành.
// Mẫu cũ templates/hop-dong-dich-vu.docx (docxtemplater) để trên đĩa đối chiếu, không dùng nữa.
export async function GET(request) {
  const auth = await requireLogin()
  if (!auth.ok) return new Response(auth.error, { status: auth.status })
  if (!THUONG_HIEU.batHopDong) {
    return new Response('Chức năng hợp đồng đang tắt (lib/thuongHieu.js → batHopDong).', {
      status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  }

  const { searchParams } = new URL(request.url)
  const clientId = searchParams.get('clientId')
  const isWord   = searchParams.get('format') === 'word'
  if (!clientId) return new Response('Missing clientId', { status: 400 })

  const supabase = getAdmin()
  // Chỉ người xem được công ty (lib/phamViCongTy.js) — trước 09/12/2026 chỉ đòi đăng nhập (báo cáo kiểm thử bảo mật).
  if (!(await coTheXemCongTy(supabase, auth.caller, clientId))) return new Response('Không có quyền xem công ty này', { status: 403 })
  const { data: c } = await supabase.from('clients')
    .select('id, name, tax_code, address, representative, client_code, monthly_fee, contract_start')
    .eq('id', clientId).single()
  if (!c) return new Response('Client not found', { status: 404 })

  const startRaw = c.contract_start || new Date()
  const fee = Number(c.monthly_fee) || 0
  const duLieu = {
    soHD: contractNumber(startRaw, c.client_code || c.tax_code || ''),
    ngayLap: viFullDate(startRaw),
    tuNgay: viShortDate(startRaw),
    denNgay: viShortDate(contractEndDate(startRaw)),
    phiThang: fee,
    phiBangChu: amountInWords(fee),
    benA: { ten: c.name, diaChi: c.address || '', mst: c.tax_code || '', daiDien: c.representative || '' },
  }

  if (isWord) {
    const fileName = 'HopDong_' + (c.client_code || c.tax_code || 'KH') + '.docx'
    return new Response(Buffer.from(buildContractDocx(duLieu)), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(fileName),
      },
    })
  }
  return new Response(buildContractHtml(duLieu), { headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}
