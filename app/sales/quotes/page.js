'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { createClient } from '@/lib/supabase'
import AppShell from '@/components/AppShell'
import {
  SECTORS, EXTRA_SERVICES, MISA_PACKAGES, HCNS_PER_HEAD, CONTRACT_STATES, PRICE_STATES,
  emptySurvey, syncDocs, priceQuote, canExportPrice, awaitingApproval, APPROVE_OVERRIDE_QUOTES,
} from '@/lib/salesPricing'
import BaoPhiPanel, { ChonKhuon } from '@/components/BaoPhiPanel'
import BaoPhiXemTruoc from '@/components/BaoPhiXemTruoc'
import { readSurveyDocx, applySurveyRows } from '@/lib/salesSurvey'
import { THUONG_HIEU } from '@/lib/thuongHieu'
import TheoDoiHopDong from '../_theoDoiHopDong'
import { BILLINGS, billingOf, normalizeItems, totalsFromItems, itemsFromFees, lineTotal, itemsNeedingReason, monthVN } from '@/lib/salesItems'
import {
  PeriodFilter, defaultPeriod, inPeriod, periodLabel, StatCard, Field, inputCls, btnPrimary, btnGhost,
  NumInput, MonthInput, useToast, api, fmt, fmtMoney, dmy, dmyTime, StageChip, GOLD, Modal, PageHead, STAGES, stageOf,
} from '../_ui'

const DRAFT_KEY = 'kd_sales_quote_draft_v1'  // khoá localStorage nội bộ — giữ nguyên để không mất nháp đang có
// Mã biểu mẫu hiện trên giao diện, vd AF.MB03 (báo giá) / AF.MB01 (phiếu khảo sát).
const TIEN_TO = THUONG_HIEU.tienToBieuMau ? THUONG_HIEU.tienToBieuMau + '.' : ''
const MA_BG = TIEN_TO + 'MB03'
const MA_KS = TIEN_TO + 'MB01'
const readDraft = () => { try { const o = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); return o && o.d && o.d.survey ? o : null } catch (_) { return null } }
const writeDraft = d => { try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ t: Date.now(), d })) } catch (_) {} }
const clearDraft = () => { try { localStorage.removeItem(DRAFT_KEY) } catch (_) {} }

// Tình trạng khách 7 bước (lưu ở khách — sales_leads.stage); 'moi' cũ tính là "Đang chăm sóc".
const stageKey = st => (st === 'moi' || !st ? 'tu_van' : st)
// Chọn "Gửi hợp đồng" / "Chốt hợp đồng" cần báo giá được phép gửi khách.
const needsExport = k => k === 'gui_hd' || k === 'chot'

function PriceChip({ status }) {
  const p = PRICE_STATES[status] || PRICE_STATES.ok
  return (
    <span className={'inline-flex flex-col items-center leading-tight text-xs px-2.5 py-0.5 border whitespace-nowrap ' +
      (p.sub ? 'rounded-xl ' : 'rounded-full ') + p.cls}>
      <span className="font-medium">{p.label}</span>
      {p.sub && <span className="text-[11px] opacity-80">{p.sub}</span>}
    </span>
  )
}

async function downloadWord(id, toast, duongDan = '/api/admin/sales/quotes/export') {
  const r = await api(duongDan, { method: 'POST', body: { id } })
  if (!r.ok) { toast(r.data.error || 'Chưa xuất được file Word', true); return null }
  const bin = atob(r.data.base64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
  const a = document.createElement('a')
  a.href = url; a.download = r.data.fileName
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
  if (r.data.drive?.ok) toast('Đã tải file Word và nộp vào thư mục Drive của báo giá')
  else toast('Đã tải file Word' + (r.data.drive?.warning ? '. ' + r.data.drive.warning : ''), !!r.data.drive?.warning)
  return r.data
}

// Hợp đồng từ báo giá (03/12/2026): từ bước "Chốt báo giá" trở đi — cùng điều kiện duocXuatHopDong ở lib/salesHopDong.js
// (không import thẳng để trang khỏi kéo bộ dựng Word vào trình duyệt). Máy chủ kiểm lại.
const duocHopDong = (q, stage) => stage !== 'that_bai' && (['chot_bao_gia', 'gui_hd', 'chot'].includes(stage) || ['sent', 'signed'].includes(q?.contract_status))
const HD_URL = '/api/admin/sales/quotes/hop-dong'

// PDF: mở sẵn cửa sổ (tránh trình duyệt chặn cửa sổ bật lên), nộp file Word vào Drive, rồi mở trang in
async function xuatHopDongPdf(id, toast) {
  const w = window.open('', '_blank')
  const r = await api(HD_URL, { method: 'POST', body: { id, chiLuu: true } })
  if (!r.ok) { if (w) w.close(); toast(r.data.error || 'Chưa xuất được hợp đồng', true); return null }
  if (w) w.location.href = HD_URL + '?id=' + encodeURIComponent(id)
  if (r.data.drive?.ok) toast('Đã mở bản in hợp đồng và nộp file Word vào thư mục Drive của báo giá')
  else toast('Đã mở bản in hợp đồng' + (r.data.drive?.warning ? '. ' + r.data.drive.warning : ''), !!r.data.drive?.warning)
  return r.data
}

export default function SalesQuotesPage() {
  const router = useRouter()
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(true)
  const [period, setPeriod] = useState(defaultPeriod)
  const [onlyPending, setOnlyPending] = useState(false)
  const [editor, setEditor] = useState(null) // { mode:'new'|'edit', id?, leadId? , restore? }
  const [draftInfo, setDraftInfo] = useState(null)
  const [qText, setQText] = useState('')
  const [fStage, setFStage] = useState('')
  // Tab "Theo dõi hợp đồng" (đề xuất 04/11/2026): đứng cạnh "Thất bại", đổi hẳn nội dung bên dưới.
  const [tabHD, setTabHD] = useState(false)
  const [lostFor, setLostFor] = useState(null)
  const [lostText, setLostText] = useState('')
  const [toastNode, toast] = useToast()

  const load = useCallback(async () => {
    const r = await api('/api/admin/sales/quotes')
    if (r.status === 401) { router.push('/login'); return }
    if (r.status === 403) { router.push('/dashboard'); return }
    if (!r.ok) { toast(r.data.error || 'Không tải được danh sách', true); setLoading(false); return }
    setRes(r.data); setLoading(false)
  }, [router]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const init = async () => {
      const { data: sd } = await createClient().auth.getSession()
      if (!sd.session) { router.push('/login'); return }
      await load()
      const sp = new URLSearchParams(window.location.search)
      if (sp.get('id')) setEditor({ mode: 'edit', id: sp.get('id') })
      else if (sp.get('new')) setEditor({ mode: 'new', leadId: sp.get('lead') || null })
      setDraftInfo(readDraft())
    }
    init()
  }, [router, load])

  const closeEditor = (reload) => {
    setEditor(null)
    window.history.replaceState(null, '', '/sales/quotes')
    setDraftInfo(readDraft())
    if (reload) load()
    window.scrollTo(0, 0)
  }

  // Tình trạng 7 bước — "Thất bại" phải ghi lý do nên mở hộp hỏi trước, không đổi ngay.
  const setStage = async (q, stage, lostReason) => {
    if (stage === 'that_bai' && lostReason === undefined) { setLostFor(q); setLostText(''); return }
    const r = await api('/api/admin/sales/quotes', { method: 'PATCH', body: { id: q.id, action: 'stage', stage, lost_reason: lostReason } })
    if (!r.ok) { toast(r.data.error || 'Chưa đổi được tình trạng', true); load(); return }
    setLostFor(null)
    toast((q.company_name || 'Khách') + ': ' + stageOf(stage).label)
    load()
  }
  const del = async (q) => {
    if (!window.confirm('Xoá báo giá số ' + q.quote_no + ' – ' + (q.company_name || '') + '? Số báo giá này sẽ không được dùng lại.')) return
    const r = await api('/api/admin/sales/quotes?id=' + q.id, { method: 'DELETE' })
    if (!r.ok) { toast(r.data.error || 'Chưa xoá được', true); return }
    toast('Đã xoá báo giá ' + q.quote_no); load()
  }

  const all = res?.quotes || []
  const chMap = useMemo(() => new Map((res?.channels || []).map(c => [c.id, c.name])), [res])

  if (loading) return <AppShell><div className="sales-ui flex items-center justify-center"><p className="text-gray-400 text-sm">Đang tải...</p></div></AppShell>
  if (!res) return <AppShell><div className="sales-ui p-8 text-sm text-gray-500">Chưa tải được dữ liệu. {toastNode}</div></AppShell>

  if (editor) {
    return (
      <AppShell>
        <div className="sales-ui">
          <QuoteEditor key={(editor.id || 'new') + (editor.restore ? '-r' : '')} editor={editor} res={res} toast={toast}
            onClose={closeEditor} onSavedNew={(id) => { setEditor({ mode: 'edit', id }); window.history.replaceState(null, '', '/sales/quotes?id=' + id); load() }} />
          {toastNode}
        </div>
      </AppShell>
    )
  }

  // Tìm theo số báo giá, tên công ty, MST, người liên hệ, SĐT (bỏ dấu cách/chấm khi so số).
  const needle = qText.trim().toLowerCase()
  const needleDigits = needle.replace(/\D/g, '')
  const match = q => {
    if (!needle) return true
    const hay = [q.quote_no, q.company_name, q.contact, q.author_name].join(' ').toLowerCase()
    const digits = [q.tax_code, q.phone].map(x => String(x || '').replace(/\D/g, '')).join(' ')
    return hay.includes(needle) || (needleDigits.length >= 3 && digits.includes(needleDigits))
  }

  const pendingAll = all.filter(q => awaitingApproval(q.price_status))
  const inKy = all.filter(q => inPeriod(q.quote_date, period)).filter(q => !onlyPending || awaitingApproval(q.price_status)).filter(match)
  const qs = inKy.filter(q => !fStage || stageKey(q.lead_stage) === fStage)
  const pl = periodLabel(period)
  const pending = inKy.filter(q => awaitingApproval(q.price_status)).length
  const sent = inKy.filter(q => q.contract_status === 'sent' || q.contract_status === 'signed').length
  const signed = inKy.filter(q => q.contract_status === 'signed').length
  // 3 con số: phí hằng tháng · thu một lần · tổng 12 tháng đầu. Báo giá chưa tách dòng (fee_* null)
  // thì vẫn lấy monthly_final như trước để số cũ không nhảy.
  const feeM = q => Number(q.fee_monthly ?? q.monthly_final) || 0
  const feeO = q => Number(q.fee_once) || 0
  const feeY1 = q => Number(q.fee_year1 ?? (Number(q.monthly_final) || 0) * 12) || 0
  const sum = inKy.reduce((a, q) => a + feeM(q), 0)
  const sumOnce = inKy.reduce((a, q) => a + feeO(q), 0)
  const sumYear1 = inKy.reduce((a, q) => a + feeY1(q), 0)
  const sumSigned = inKy.filter(q => q.contract_status === 'signed').reduce((a, q) => a + feeY1(q), 0)
  // Mọi cột canh giữa cả tiêu đề lẫn nội dung, riêng cột Khách hàng canh trái — tiêu đề và số liệu
  // luôn thẳng một hàng (trước đây trộn trái/phải nên nhìn lộn xộn).
  const th = ''
  const td = ''

  return (
    <AppShell>
      <div className="sales-ui">
      <div className="px-4 md:px-8 py-5">
        <div className="mb-4">
          <PageHead title="Báo giá" sub={'Phí tự tính theo bảng giá của công ty (TL.PT.01); xuất Word báo phí theo biểu mẫu của công ty'}>
                        {res.perms.view && <button onClick={() => setEditor({ mode: 'new' })} className={btnPrimary}>+ Tạo báo giá mới</button>}
          </PageHead>
        </div>

        {draftInfo && (draftInfo.d.survey.company || '').trim() && (
          <div className="flex items-center gap-3 flex-wrap bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 mb-4">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-amber-900">Còn một báo giá đang soạn dở</p>
              <p className="text-xs text-amber-800">{draftInfo.d.survey.company} · lưu tạm lúc {new Date(draftInfo.t).toLocaleString('vi-VN')}</p>
            </div>
            <button onClick={() => setEditor({ mode: draftInfo.d.id ? 'edit' : 'new', id: draftInfo.d.id, restore: true })} className={btnPrimary}>Mở lại</button>
            <button onClick={() => { clearDraft(); setDraftInfo(null) }} className={btnGhost}>Bỏ</button>
          </div>
        )}

        {res.perms.approve && pendingAll.length > 0 && (
          <button onClick={() => { setOnlyPending(v => !v); setPeriod(p => ({ ...p, mode: 'all' })) }}
            className="w-full text-left flex items-center gap-3 bg-red-50 border border-red-200 rounded-2xl px-4 py-3 mb-4 hover:border-red-300">
            <span className="text-2xl">🔏</span>
            <span className="flex-1 text-sm text-red-900"><b>{pendingAll.length} báo giá</b> đang chờ duyệt — nhân viên chỉ xuất được file gửi khách sau khi quản trị duyệt
              {pendingAll.some(q => q.price_status === 'pending') && <> (<b>{pendingAll.filter(q => q.price_status === 'pending').length}</b> báo giá đề xuất khác biểu phí)</>}</span>
            <span className="text-sm text-red-700 underline">{onlyPending ? 'Xem tất cả' : 'Lọc ra để duyệt'}</span>
          </button>
        )}


        {/* Tình trạng 7 bước + Theo dõi hợp đồng — tab chia ĐỀU trong một khung (anh chỉ 01/11/2026) */}
        <div className="s-tabs grid-cols-3 sm:grid-cols-5 lg:grid-cols-9">
          {[{ k: '', label: 'Tất cả' }, ...STAGES].map(c => {
            const n = c.k ? inKy.filter(q => stageKey(q.lead_stage) === c.k).length : inKy.length
            const on = !tabHD && fStage === c.k
            return (
              <button key={c.k || 'all'} onClick={() => { setTabHD(false); setFStage(c.k) }} className={'s-tab' + (on ? ' on' : '')}>
                <span className="lb">{c.label}</span><span className="n num">{n}</span>
              </button>
            )
          })}
          {/* Hợp đồng chốt xong sang đây: khách đã trả bao nhiêu, tháng nào, còn thiếu bao nhiêu */}
          <button onClick={() => setTabHD(true)} className={'s-tab' + (tabHD ? ' on' : '')}
            style={tabHD ? undefined : { color: '#8E1D17', background: '#FBF0C4' }}>
            <span>📒</span><span className="lb">Theo dõi HĐ</span>
          </button>
        </div>

        {tabHD ? <TheoDoiHopDong toast={toast} /> : (<>
        {/* Ô tìm giãn hết phần còn trống, bộ lọc kỳ dồn về cuối hàng */}
        <div className="s-filter">
          <input value={qText} onChange={e => setQText(e.target.value)} placeholder="Tìm số BG, tên công ty, MST, người liên hệ, SĐT…"
            className="s-input !w-auto flex-1 min-w-[260px]" />
          {onlyPending && <span className="text-xs px-2 py-1 rounded-lg bg-red-100 text-red-800">Đang lọc: chờ duyệt</span>}
          <div className="ml-auto"><PeriodFilter value={period} onChange={p => { setPeriod(p); setOnlyPending(false) }} /></div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
          <StatCard label="Tổng báo giá" value={inKy.length} foot={pl + (pending ? ' · ' + pending + ' chờ duyệt' : '')} tone="red" />
          <StatCard label="Hợp đồng đã gửi" value={sent} foot={inKy.length ? Math.round(sent * 100 / inKy.length) + '% số báo giá' : '—'} tone="amb" />
          <StatCard label="Hợp đồng đã chốt" value={signed} foot={sent ? Math.round(signed * 100 / sent) + '% số đã gửi' : '—'} tone="grn" />
          <StatCard label="Phí hằng tháng" value={fmt(sum)} unit="đ/tháng" foot={sumOnce ? 'thu một lần ' + fmt(sumOnce) + ' đ' : pl} tone="blue" />
          <StatCard label="Tổng 12 tháng đầu" value={fmt(sumYear1)} unit="đ" foot={sumSigned ? 'đã chốt ' + fmt(sumSigned) + ' đ' : 'chưa có hợp đồng chốt'} tone="gold" />
        </div>
        <div className="s-panel">
          {!qs.length ? (
            <div className="py-12 text-center">
              <p className="text-sm text-gray-500">{all.length ? 'Không có báo giá nào khớp bộ lọc' : 'Chưa có báo giá nào'}</p>
              <p className="text-xs text-gray-400 mt-1">{all.length ? 'Đổi từ khoá tìm kiếm, chọn kỳ khác hoặc bấm “Tất cả”' : 'Bấm “+ Tạo báo giá mới”, nhập khảo sát hoặc tải file khảo sát của khách lên'}</p>
            </div>
          ) : (
            <div className="s-scroll">
              <table className="s-tbl">
                <thead>
                  <tr>
                    <th className={th}>Số</th>
                    <th className="l">Khách hàng</th>
                    <th className={th}>Ngày</th>
                    <th className={th}>Phí hằng tháng</th>
                    <th className={th}>Thu một lần</th>
                    <th className={th}>12 tháng đầu</th>
                    <th className={th}>Lưu ý</th>
                    <th className={th}>Tình trạng</th>
                    <th className={th}>Người lập</th>
                    <th className={th}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {qs.map(q => {
                    const exportable = canExportPrice(q.price_status)
                    const stInfo = stageOf(q.lead_stage)
                    return (
                      <tr key={q.id}>
                        <td className={td}><button onClick={() => setEditor({ mode: 'edit', id: q.id })} className="font-semibold text-[#B3261E] num hover:underline">{q.quote_no}</button></td>
                        <td className="l min-w-[240px] max-w-[320px]">
                          <p className="text-gray-900 font-medium truncate">{q.company_name || '—'}</p>
                          <p className="text-xs text-gray-500 truncate">{q.tax_code ? 'MST ' + q.tax_code : 'Chưa có MST'}{q.channel_id ? ' · ' + chMap.get(q.channel_id) : ''}</p>
                          {(q.contact || q.phone) && (
                            <p className="text-xs text-gray-500 truncate">👤 {[q.contact, q.phone].filter(Boolean).join(' · ')}</p>
                          )}
                        </td>
                        <td className={td + ' whitespace-nowrap text-gray-700'}>{dmy(q.quote_date)}</td>
                        <td className="num whitespace-nowrap">
                          {fmtMoney(feeM(q))}
                          {q.override_on && <p className="text-xs text-gray-400 line-through">{fmtMoney(q.standard_monthly)}</p>}
                        </td>
                        <td className="num whitespace-nowrap">{feeO(q) ? fmtMoney(feeO(q)) : <span className="text-gray-300">—</span>}</td>
                        <td className="num whitespace-nowrap font-semibold">{fmtMoney(feeY1(q))}
                          {q.fee_monthly == null && <p className="text-[11px] font-normal text-gray-400">chưa tách dòng</p>}
                        </td>
                        <td className={td}><PriceChip status={q.price_status} /></td>
                        <td className={td}>
                          <select value={stageKey(q.lead_stage)} disabled={!q.canEdit || !q.lead_id} onChange={e => setStage(q, e.target.value)}
                            title={q.lead_stage === 'that_bai' && q.lost_reason ? 'Lý do: ' + q.lost_reason : undefined}
                            className={'px-2 py-1 rounded-lg text-xs border ' + stInfo.cls} style={stInfo.style}>
                            {STAGES.map(c => <option key={c.k} value={c.k} disabled={needsExport(c.k) && !exportable}
                              style={{ background: c.hex, color: c.fg }}>{c.label}</option>)}
                          </select>
                          {q.lead_stage === 'that_bai' && q.lost_reason && <p className="text-[11px] text-gray-400 mt-0.5 max-w-[140px] mx-auto truncate">{q.lost_reason}</p>}
                        </td>
                        <td className={td + ' text-gray-500 whitespace-nowrap'}>{q.author_name || '—'}</td>
                        <td className={td + ' whitespace-nowrap'}>
                          <div className="inline-flex items-center gap-1">
                            <button onClick={() => setEditor({ mode: 'edit', id: q.id })} className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50">Mở</button>
                            {exportable && (q.canEdit || res.perms.approve) && (
                              <button onClick={() => downloadWord(q.id, toast)} className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50">Word</button>
                            )}
                            {exportable && (q.canEdit || res.perms.approve) && duocHopDong(q, q.lead_stage) && (
                              <button onClick={() => downloadWord(q.id, toast, HD_URL)} title="Hợp đồng Word (tự nộp vào Drive của báo giá)"
                                className="text-xs px-2.5 py-1 rounded-lg border border-[#D0A63A] text-[#8E1D17] hover:bg-indigo-50">HĐ</button>
                            )}
                            {q.drive_folder_url && <a href={q.drive_folder_url} target="_blank" rel="noopener noreferrer" className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 hover:bg-gray-50">Drive</a>}
                            {q.canEdit && q.contract_status !== 'signed' && (
                              <button onClick={() => del(q)} className="text-xs px-2.5 py-1 rounded-lg text-red-600 hover:bg-red-50">Xoá</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
        </>)}
      </div>

      {lostFor && (
        <Modal title={'Thất bại — ' + (lostFor.company_name || '')} onClose={() => setLostFor(null)}
          footer={<>
            <button onClick={() => setLostFor(null)} className={btnGhost}>Hủy</button>
            <button onClick={() => setStage(lostFor, 'that_bai', lostText)} disabled={!lostText.trim()} className={btnPrimary}>Xác nhận thất bại</button>
          </>}>
          <Field label="Lý do khách không ký" hint="dùng để thống kê lý do mất khách">
            <input autoFocus value={lostText} onChange={e => setLostText(e.target.value)} className={inputCls}
              placeholder="VD: giá cao, chọn đơn vị khác, chưa có nhu cầu…" />
          </Field>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {['Giá cao', 'Chọn đơn vị khác', 'Chưa có nhu cầu', 'Không liên lạc được'].map(r => (
              <button key={r} onClick={() => setLostText(r)} className="text-xs px-2.5 py-1 rounded-lg border border-gray-200 hover:border-gray-400">{r}</button>
            ))}
          </div>
        </Modal>
      )}
      {toastNode}
      </div>
    </AppShell>
  )
}

// Khung một bước nhập liệu. PHẢI khai báo ngoài QuoteEditor: khai báo bên trong thì mỗi lần gõ
// phím React coi là component mới, dựng lại cả khối và ô đang gõ mất con trỏ.
// Tiêu đề dạng "Bước 2 · Thông tin khách hàng" tách thành nhãn BƯỚC 2 + tên bước.
function Card({ title, children }) {
  const m = /^Bước (\d+) · (.*)$/.exec(title)
  return (
    <div className="s-panel">
      <div className="s-card-h">{m && <span className="st">BƯỚC {m[1]}</span>}{m ? m[2] : title}</div>
      <div className="s-card-b">{children}</div>
    </div>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
function QuoteEditor({ editor, res, toast, onClose, onSavedNew }) {
  const [d, setD] = useState(null)       // bản đang soạn
  const [meta, setMeta] = useState(null) // thông tin báo giá đã lưu (số, trạng thái, quyền…)
  const [leads, setLeads] = useState(null)
  const [file, setFile] = useState(null)
  const [importMsg, setImportMsg] = useState(null)
  const [dup, setDup] = useState(null)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [review, setReview] = useState('')
  const fileRef = useRef(null)

  useEffect(() => {
    const init = async () => {
      if (editor.restore) {
        const dr = readDraft()
        if (dr) { setD(dr.d); setDirty(true) }
      }
      if (editor.mode === 'edit') {
        const r = await api('/api/admin/sales/quotes?id=' + editor.id)
        if (!r.ok) { toast(r.data.error || 'Không mở được báo giá', true); onClose(false); return }
        const q = r.data.data
        setMeta({ ...q, canEdit: r.data.canEdit, lead: r.data.lead, driveReady: r.data.driveReady, driveRootUrl: r.data.driveRootUrl })
        if (!editor.restore) setD({
          id: q.id, lead_id: q.lead_id, survey: { ...emptySurvey(), ...q.survey },
          override: { on: !!q.override_on, amount: Number(q.override_amount) || 0, reason: q.override_reason || '' },
          // Báo giá cũ chưa tách dòng thì bảng để trống — bấm "Dựng lại từ biểu phí" là có ngay.
          items: r.data.items || [],
        })
      } else {
        setMeta({ canEdit: true, driveReady: res.driveReady })
        if (!editor.restore) setD({ id: null, lead_id: editor.leadId || null, channel_id: '', source_note: '', survey: emptySurvey(),
          override: { on: false, amount: 0, reason: '' }, items: [] })
        const r = await api('/api/admin/sales/leads')
        if (r.ok) {
          setLeads(r.data)
          // Lập từ trang Khách tiềm năng: điền sẵn thông tin khách vào phiếu.
          if (editor.leadId && !editor.restore) {
            const l = r.data.leads.find(x => x.id === editor.leadId)
            if (l) setD(p => ({ ...p, survey: { ...p.survey, company: l.company_name || '', mst: l.tax_code || '', contact: l.contact_name || '', phone: l.phone || '', email: l.email || '', address: l.address || '' } }))
          }
        }
      }
    }
    init()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Lưu nháp tạm trên máy — trang tải lại / lỡ đóng tab vẫn mở lại được đúng chỗ đang làm.
  useEffect(() => {
    if (!d || !dirty) return
    const t = setTimeout(() => writeDraft(d), 600)
    return () => clearTimeout(t)
  }, [d, dirty])

  const priced = useMemo(() => d ? priceQuote(d.survey, d.override) : null, [d])

  if (!d || !meta) return <div className="p-8 text-sm text-gray-400">Đang mở báo giá…</div>

  const isNew = !d.id
  const locked = !meta.canEdit || meta.contract_status === 'signed'
  const s = d.survey
  const upd = fn => { setD(p => { const n = structuredClone(p); fn(n); syncDocs(n.survey); return n }); setDirty(true) }
  const setS = (k, v) => upd(n => { n.survey[k] = v })
  const f = priced.fees

  const importFile = async (fl) => {
    if (!fl) return
    if (!/\.docx$/i.test(fl.name)) { setImportMsg({ bad: true, text: 'Chỉ nhận file Word .docx (mẫu ' + MA_KS + ')' }); return }
    try {
      const rows = readSurveyDocx(new Uint8Array(await fl.arrayBuffer()))
      const next = structuredClone(d.survey)
      const got = applySurveyRows(rows, next)
      if (!got.length) throw new Error('Không nhận ra ô nào trong file. Kiểm tra lại có đúng mẫu ' + MA_KS + ' không.')
      syncDocs(next)
      setD(p => ({ ...p, survey: next })); setDirty(true)
      setFile(fl)
      setImportMsg({ bad: false, text: 'Đã điền ' + got.length + ' ô từ file: ' + got.join(', ') + '. Kiểm tra lại rồi bổ sung ô còn thiếu.' })
      if (next.mst) checkDup(next.mst)
    } catch (e) {
      setImportMsg({ bad: true, text: 'Chưa đọc được file: ' + (e.message || 'lỗi không xác định') })
    }
  }

  const checkDup = async (mst) => {
    if (!isNew || d.lead_id || !String(mst || '').trim()) { setDup(null); return }
    const r = await api('/api/admin/sales/leads?check=1&tax=' + encodeURIComponent(mst))
    if (r.ok) setDup(r.data)
  }

  const save = async () => {
    if (!s.company.trim()) { toast('Nhập tên công ty khách hàng trước đã', true); return }
    if (d.override.on && !d.override.reason.trim()) { toast('Ghi lý do đề xuất mức phí khác', true); return }
    if (isNew && !d.lead_id && !d.channel_id) { toast('Chọn kênh khách đến, hoặc chọn khách tiềm năng đã có', true); return }
    const payload = isNew
      ? { lead_id: d.lead_id, channel_id: d.channel_id, source_note: d.source_note, survey: s, override: d.override, items }
      : { id: d.id, action: 'update', survey: s, override: d.override, items }
    let body = payload
    if (file) { body = new FormData(); body.append('payload', JSON.stringify(payload)); body.append('surveyFile', file) }
    setSaving(true)
    const r = await api('/api/admin/sales/quotes', { method: isNew ? 'POST' : 'PATCH', body })
    setSaving(false)
    if (r.status === 409 && r.data.duplicateLead) {
      const l = r.data.duplicateLead
      if (window.confirm('MST này đã có khách tiềm năng "' + (l.company_name || '') + '". Gắn báo giá vào khách đó?')) {
        upd(n => { n.lead_id = l.id })
        toast('Đã chọn khách tiềm năng có sẵn — bấm Lưu lần nữa')
      }
      return
    }
    if (!r.ok) { toast(r.data.error || 'Chưa lưu được báo giá', true); return }
    clearDraft(); setDirty(false); setFile(null)
    const q = r.data.data
    const dv = r.data.drive || {}
    toast((isNew ? 'Đã lưu báo giá số ' : 'Đã lưu thay đổi báo giá ') + q.quote_no +
      (awaitingApproval(q.price_status) ? ' — chờ quản trị duyệt, duyệt xong mới xuất được file gửi khách' : '') +
      (dv.filed?.length ? '. Đã nộp ' + dv.filed.join(' + ') + ' vào Drive' : '') +
      (dv.warning ? '. ' + dv.warning : ''), !!dv.warning)
    if (r.data.items) upd(n => { n.items = r.data.items })
    if (isNew) onSavedNew(q.id)
    else {
      setMeta(m => ({ ...m, ...q }))
    }
  }

  const doReview = async (decision) => {
    const r = await api('/api/admin/sales/quotes', { method: 'PATCH', body: { id: d.id, action: 'review', decision, note: review } })
    if (!r.ok) { toast(r.data.error || 'Chưa duyệt được', true); return }
    toast(decision === 'approve'
      ? 'Đã duyệt báo giá' + (r.data.drive?.filed?.length ? ' và nộp file báo giá vào Drive' : r.data.drive?.warning ? '. ' + r.data.drive.warning : '')
      : 'Đã từ chối báo giá', !!(decision === 'approve' && r.data.drive?.warning))
    setMeta(m => ({ ...m, price_status: r.data.price_status, review_note: review || null,
      drive_folder_url: r.data.drive?.folderUrl || m.drive_folder_url }))
    setReview('')
  }

  const setStage = async (stage) => {
    let lostReason
    if (stage === 'that_bai') {
      lostReason = window.prompt('Lý do khách không ký (giá cao, chọn đơn vị khác, chưa có nhu cầu…):', '')
      if (!lostReason || !lostReason.trim()) return
    }
    const r = await api('/api/admin/sales/quotes', { method: 'PATCH', body: { id: d.id, action: 'stage', stage, lost_reason: lostReason } })
    if (!r.ok) { toast(r.data.error || 'Chưa đổi được tình trạng', true); return }
    setMeta(m => ({ ...m, contract_status: r.data.contract_status, lead: m.lead ? { ...m.lead, stage } : m.lead }))
    toast('Đã chuyển: ' + stageOf(stage).label)
  }

  // Bảng khoản phí: nguồn duy nhất để tính 3 con số của báo giá.
  const items = d.items || []
  const totals = totalsFromItems(normalizeItems(items, meta.quote_date?.slice(0, 7)))
  const thieuLyDo = itemsNeedingReason(normalizeItems(items, meta.quote_date?.slice(0, 7)))
  const setItems = fn => { setD(p => { const n = structuredClone(p); n.items = fn(n.items || []); return n }); setDirty(true) }
  const setItem = (i, k, v) => setItems(list => list.map((it, j) => j === i ? { ...it, [k]: v } : it))
  const addItem = () => setItems(list => [...list, {
    service: '', billing: 'monthly', amount: 0, months: null,
    start_month: meta.quote_date?.slice(0, 7) || monthVN(), to_savitax: true, tinh_hoa_hong: true, standard_amount: null, note: '',
  }])
  const fromFees = () => {
    if (items.length && !window.confirm('Dựng lại bảng khoản phí từ biểu phí? Các dòng đang có sẽ bị thay hết.')) return
    setItems(() => itemsFromFees(priced.fees, { month: meta.quote_date?.slice(0, 7), monthlyFinal: priced.monthlyFinal }))
    toast('Đã dựng bảng khoản phí từ biểu phí — kiểm lại cách thu và tháng thu giúp em')
  }

  const leadOptions = (leads?.leads || []).filter(l => l.canEdit && l.stage !== 'chot' && l.stage !== 'that_bai')
  const chosenLead = d.lead_id ? ((leads?.leads || []).find(l => l.id === d.lead_id) || meta.lead) : null
  const savedStatus = meta.price_status
  const exportable = !isNew && !dirty && canExportPrice(savedStatus)

  const T = (k, label, opt = {}) => (
    <Field label={label} hint={opt.hint} className={opt.span ? 'sm:col-span-2' : ''}>
      <input value={s[k] || ''} disabled={locked} onChange={e => setS(k, e.target.value)} onBlur={opt.onBlur} className={inputCls} placeholder={opt.ph} />
    </Field>
  )
  const N = (k, label, hint) => (
    <Field label={label} hint={hint}><NumInput value={s[k]} disabled={locked} onChange={v => setS(k, v)} /></Field>
  )
  const Tog = (k, label) => (
    <label className={'flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ' + (s[k] ? 'border-[#B3261E] bg-[#FBF0C4] text-[#B3261E] font-medium' : 'border-[#E6D9A8] bg-white text-gray-700')}>
      <input type="checkbox" checked={!!s[k]} disabled={locked} onChange={e => setS(k, e.target.checked)} className="accent-[#B3261E]" />{label}
    </label>
  )
  return (
    <div className="px-4 md:px-8 py-5">
      {/* Thanh trên cùng ghim khi cuộn: nút quay lại nổi bật + Lưu / Xuất Word luôn trong tầm tay */}
      <div className="s-topbar mb-4">
        <button onClick={() => { if (!dirty || window.confirm('Có thay đổi chưa lưu (vẫn giữ trong bản nháp tạm). Quay lại danh sách?')) onClose(true) }}
          className="s-back"><span className="ar" aria-hidden="true">←</span>Danh sách báo giá</button>
        <h1 className="text-lg font-bold text-[#2B2118]">
          {isNew ? 'Báo giá mới' : <>Báo giá số <span className="text-[#B3261E] num">{meta.quote_no}</span></>}
        </h1>
        {!isNew && <span className="text-sm text-[#6F6354]">ngày {dmy(meta.quote_date)} · {meta.author_name || '—'}</span>}
        {!isNew && <PriceChip status={savedStatus} />}
        {locked && <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{meta.contract_status === 'signed' ? 'Đã chốt HĐ — chỉ xem' : 'Chỉ xem — báo giá của người khác'}</span>}
        <div className="ml-auto flex gap-2">
          {!isNew && (
            <button onClick={() => downloadWord(d.id, toast).then(r => { if (r?.drive?.folderUrl) setMeta(m => ({ ...m, drive_folder_url: r.drive.folderUrl })) })}
              disabled={!exportable || !(meta.canEdit || res.perms.approve)} className={btnGhost}>📄 Xuất Word</button>
          )}
          {!locked && (
            <button onClick={save} disabled={saving || (!isNew && !dirty)} className={btnPrimary}>
              {saving ? 'Đang lưu…' : isNew ? 'Lưu báo giá' : dirty ? 'Lưu thay đổi' : 'Đã lưu'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-4 items-start">
        <div className="xl:col-span-3 space-y-4">
          {/* Khách tiềm năng — mọi báo giá gắn với 1 khách để báo cáo theo kênh không hụt */}
          <Card title="Khách hàng thuộc kênh nào">
            {chosenLead ? (
              <div className="flex items-center gap-2 flex-wrap text-sm">
                <span className="text-gray-500">Khách tiềm năng:</span>
                <Link href={'/sales?lead=' + chosenLead.id} className="font-medium text-[#B3261E] hover:underline">{chosenLead.company_name || chosenLead.contact_name}</Link>
                {chosenLead.stage && <StageChip stage={chosenLead.stage} />}
                {isNew && !editor.leadId && <button onClick={() => upd(n => { n.lead_id = null })} className="text-xs text-gray-500 underline">Đổi</button>}
              </div>
            ) : isNew ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Chọn khách tiềm năng đã có" className="sm:col-span-2">
                  <select value="" onChange={e => { const id = e.target.value; if (!id) return; const l = leadOptions.find(x => x.id === id)
                    upd(n => { n.lead_id = id; if (l) { n.survey.company = n.survey.company || l.company_name || ''; n.survey.mst = n.survey.mst || l.tax_code || ''; n.survey.contact = n.survey.contact || l.contact_name || ''; n.survey.phone = n.survey.phone || l.phone || ''; n.survey.email = n.survey.email || l.email || '' } }) }}
                    className={inputCls}>
                    <option value="">{leads ? '— Khách mới chưa có trong danh sách —' : 'Đang tải…'}</option>
                    {leadOptions.map(l => <option key={l.id} value={l.id}>{(l.company_name || l.contact_name) + (l.phone ? ' · ' + l.phone : '')}</option>)}
                  </select>
                </Field>
                <Field label="Hoặc: kênh khách đến *" hint="tạo khách tiềm năng mới">
                  <select value={d.channel_id} onChange={e => upd(n => { n.channel_id = e.target.value })} className={inputCls}>
                    <option value="">— Chọn kênh —</option>
                    {(res.channels || []).filter(c => c.is_active).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
                <Field label="Chi tiết nguồn" hint="bài đăng, người giới thiệu…">
                  <input value={d.source_note} onChange={e => upd(n => { n.source_note = e.target.value })} className={inputCls} />
                </Field>
                {dup && (dup.leads?.length > 0 || dup.clients?.length > 0) && (
                  <div className="sm:col-span-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-sm text-amber-900 space-y-1">
                    {dup.clients.map(c => <p key={c.id}>🏢 MST trùng công ty <b>đang phục vụ</b>: {c.name}</p>)}
                    {dup.leads.map(l => (
                      <p key={l.id}>👤 Đã có khách tiềm năng <b>{l.company_name || l.contact_name}</b> ·{' '}
                        <button onClick={() => { upd(n => { n.lead_id = l.id }); setDup(null) }} className="underline">Gắn báo giá vào khách này</button></p>
                    ))}
                  </div>
                )}
              </div>
            ) : <p className="text-sm text-gray-400">Báo giá cũ chưa gắn khách tiềm năng</p>}
          </Card>

          {!locked && (
            <Card title="Bước 1 · Nhập từ file khảo sát">
              <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); importFile(e.dataTransfer.files[0]) }}
                className="border-2 border-dashed border-gray-200 rounded-xl px-4 py-5 text-center">
                <button onClick={() => fileRef.current?.click()} className={btnGhost}>Chọn file khảo sát (.docx)</button>
                <p className="text-xs text-gray-500 mt-2">Kéo thả file {MA_KS} vào đây, app tự điền các ô bên dưới. Không có file thì nhập tay cũng được.</p>
                <input ref={fileRef} type="file" accept=".docx" hidden onChange={e => { importFile(e.target.files[0]); e.target.value = '' }} />
                {file && <p className="text-xs text-emerald-700 mt-2">📎 {file.name} — sẽ nộp vào Drive khi lưu</p>}
                {!file && meta.survey_file_name && <p className="text-xs text-gray-500 mt-2">📎 Đã có file khảo sát: {meta.survey_file_name}</p>}
              </div>
              {importMsg && <p className={'text-sm mt-2 ' + (importMsg.bad ? 'text-red-600' : 'text-emerald-700')}>{importMsg.text}</p>}
            </Card>
          )}

          <Card title="Bước 2 · Thông tin khách hàng">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {T('company', 'Tên công ty *', { span: true })}
              {T('mst', 'Mã số thuế', { onBlur: e => checkDup(e.target.value) })}
              {T('contact', 'Người liên hệ')}
              {T('phone', 'Điện thoại')}
              {T('email', 'Email')}
              {T('address', 'Địa chỉ', { span: true })}
            </div>
          </Card>

          <Card title="Bước 3 · Loại báo phí và thông tin tính phí">
            <ChonKhuon s={s} upd={upd} locked={locked} inputCls={inputCls} />
            {(s.bp?.form || 'k3_ketoan') === 'k3_ketoan' && (<>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Field label="Nhóm ngành" className="sm:col-span-3">
                <select value={s.sector} disabled={locked} onChange={e => setS('sector', e.target.value)} className={inputCls}>
                  {Object.keys(SECTORS).map(k => <option key={k} value={k}>{SECTORS[k].label}</option>)}
                </select>
              </Field>
              <p className="sm:col-span-3 text-xs font-semibold text-gray-500 uppercase tracking-wide -mb-1">Chứng từ phát sinh mỗi tháng</p>
              {N('invIn', 'SLHĐ mua vào')}
              {N('invOut', 'SLHĐ bán ra')}
              {N('bankStmt', 'Số tờ sao kê ngân hàng')}
              <Field label="Tổng chứng từ/tháng">
                <input value={fmt(s.docs)} readOnly className={inputCls + ' bg-gray-50 tabular-nums font-semibold'} />
              </Field>
              {N('invRetail', 'HĐ bán lẻ từ máy tính tiền', 'không tính phí theo từng hóa đơn')}
              {N('revenueYear', 'Doanh thu (đồng/năm)')}
              {T('taxMix', 'Cơ cấu thuế suất', { ph: 'VD: 100% thuế suất 8%' })}
              <p className="sm:col-span-3 text-xs font-semibold text-gray-500 uppercase tracking-wide -mb-1">Nhân sự</p>
              {N('laborBh', 'Lao động tham gia BHXH')}
              {N('laborNoBh', 'Lao động không tham gia BHXH')}
              {N('internalAcc', 'Kế toán nội bộ')}
              <p className="sm:col-span-3 text-xs font-semibold text-gray-500 uppercase tracking-wide -mb-1">Phần mềm và hồ sơ thuế</p>
              {T('software', 'Phần mềm kế toán')}
              {T('einvoice', 'Hóa đơn điện tử')}
              {T('settled', 'Tình trạng quyết toán thuế', { ph: 'VD: chưa quyết toán từ 2021' })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
              {Tog('customs', 'Xuất nhập khẩu (có tờ khai hải quan)')}
              {Tog('wantHcns', 'Theo dõi BHXH định kỳ')}
              {Tog('wantBctc', 'Chuẩn bị, giải trình quyết toán năm (Gói 2)')}
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
              <Field label="Gói dịch vụ">
                <select value={s.goi} disabled={locked} onChange={e => setS('goi', Number(e.target.value))} className={inputCls}>
                  <option value={2}>Gói 2 — kế toán và thuế</option><option value={1}>Gói 1 — kê khai thuế</option>
                </select>
              </Field>
              {N('banks', 'Số tài khoản ngân hàng', 'từ TK thứ 4 có phụ phí')}
              {N('warehouses', 'Số kho', 'từ kho thứ 2 có phụ phí')}
              <Field label="Bậc theo hóa đơn (chỉ khi số liệu trùng mốc)">
                <select value={s.invBac} disabled={locked} onChange={e => setS('invBac', Number(e.target.value))} className={inputCls}>
                  <option value={0}>Tự động</option>{[1,2,3,4,5,6,7,8].map(b => <option key={b} value={b}>Bậc {b}</option>)}
                </select>
              </Field>
              <Field label="Bậc theo doanh thu (chỉ khi số liệu trùng mốc)">
                <select value={s.revBac} disabled={locked} onChange={e => setS('revBac', Number(e.target.value))} className={inputCls}>
                  <option value={0}>Tự động</option>{[1,2,3,4,5,6,7,8].map(b => <option key={b} value={b}>Bậc {b}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
              {Tog('fdi', 'Vốn đầu tư nước ngoài (FDI)')}
              {Tog('fx', 'Có giao dịch ngoại tệ')}
              {Tog('related', 'Có giao dịch với công ty liên kết')}
              {Tog('incentive', 'Có ưu đãi, miễn giảm thuế')}
            </div>
            {(s.customs || s.wantHcns) && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                {s.customs && T('customsCount', 'Số tờ khai hải quan', { ph: 'VD: 02 – 03 tờ khai/tháng' })}
                {s.wantHcns && N('hcnsHeads', 'Số lao động theo dõi BHXH')}
              </div>
            )}
            </>)}
            <BaoPhiPanel s={s} upd={upd} locked={locked} />
          </Card>

                    <Card title="Bước 4 · Bảng khoản phí (dùng để tính doanh số)">
            <p className="text-xs text-gray-500 mb-2">
              Mỗi khoản thu một dòng. <b>Cách thu</b> quyết định tiền rơi vào tháng nào: khoản một lần chỉ tính ở tháng đã ghi,
              khoản hằng tháng tính mọi tháng. Số tiền chưa gồm VAT; chưa biết số thì để 0, chốt xong nhập lại.
              <br /><b>{THUONG_HIEU.ten} thu</b>: bỏ tick cho khoản khách trả thẳng bên thứ ba (vd MISA) — vẫn in trên báo giá, không vào công nợ.
              <b> Tính HH kinh doanh</b>: bỏ tick thì vẫn thu tiền và vẫn vào công nợ, chỉ không tính doanh số / hoa hồng Phòng Kinh doanh.
            </p>
            {!items.length ? (
              <div className="text-center py-6 border border-dashed border-[#E6D9A8] rounded-xl">
                <p className="text-sm text-gray-500">Chưa có dòng phí nào</p>
                {!locked && (
                  <div className="flex gap-2 justify-center mt-2">
                    <button onClick={fromFees} className={btnPrimary}>Dựng từ biểu phí</button>
                    <button onClick={addItem} className={btnGhost}>+ Thêm dòng trống</button>
                  </div>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="s-tbl">
                  <thead>
                    <tr>
                      <th className="l">Dịch vụ</th>
                      <th>Cách thu</th>
                      <th>Số tiền</th>
                      <th>Tháng bắt đầu thu</th>
                      <th title={THUONG_HIEU.ten + ' thu: bỏ tick cho khoản khách trả thẳng bên thứ ba (vd MISA) — vẫn in trên báo giá, không vào công nợ. Tính HH KD: bỏ tick thì vẫn thu tiền và vẫn vào công nợ, chỉ không tính hoa hồng Phòng Kinh doanh.'}>Ghi nhận ⓘ</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((it, i) => {
                      const lech = it.standard_amount != null && Number(it.amount) !== Number(it.standard_amount)
                      return (
                        <tr key={i}>
                          <td className="l min-w-[200px]">
                            <input value={it.service} disabled={locked} onChange={e => setItem(i, 'service', e.target.value)}
                              placeholder="Tên dịch vụ" className="s-input !py-1.5" />
                            {(lech || it.note) && (
                              <input value={it.note || ''} disabled={locked} onChange={e => setItem(i, 'note', e.target.value)}
                                placeholder={lech ? 'Lý do báo khác biểu phí (bắt buộc)' : 'Ghi chú in kèm'}
                                className={'s-input !py-1 !text-xs mt-1 ' + (lech && !it.note ? '!border-red-400' : '')} />
                            )}
                            {lech && <p className="text-[11px] text-gray-500 mt-0.5">Biểu phí: <span className="num">{fmtMoney(it.standard_amount)}</span></p>}
                          </td>
                          <td>
                            <select value={it.billing} disabled={locked} onChange={e => setItem(i, 'billing', e.target.value)}
                              className="s-input !py-1.5 !w-auto">
                              {BILLINGS.map(b => <option key={b.k} value={b.k}>{b.label}</option>)}
                            </select>
                            {it.billing === 'multi' && (
                              <div className="flex items-center gap-1 justify-center mt-1">
                                <NumInput value={it.months || 1} disabled={locked} onChange={v => setItem(i, 'months', v)} className="s-input !py-1 !w-16 num" />
                                <span className="text-[11px] text-gray-500">tháng</span>
                              </div>
                            )}
                          </td>
                          <td className="min-w-[120px]">
                            <NumInput value={it.amount} disabled={locked} onChange={v => setItem(i, 'amount', v)} className="s-input !py-1.5 num" />
                            {it.billing === 'multi' && <p className="text-[11px] text-gray-500 mt-0.5">= <span className="num">{fmtMoney(lineTotal(it))}</span></p>}
                          </td>
                          <td>
                            <MonthInput value={it.start_month || ''} disabled={locked}
                              onChange={v => setItem(i, 'start_month', v)} className="s-input !py-1.5" />
                          </td>
                          {/* Hai ô tick gộp một cột cho đỡ tràn ngang, mỗi ô có nhãn ngay cạnh:
                              <Tên công ty> thu = tiền có về công ty không (bỏ tick: khách trả thẳng bên thứ ba, vd MISA)
                              Tính HH KD  = có tính hoa hồng Phòng Kinh doanh không (bỏ tick vẫn thu tiền như thường) */}
                          <td className="l whitespace-nowrap">
                            <label className="flex items-center gap-1.5 text-[11px] text-gray-600 cursor-pointer">
                              <input type="checkbox" checked={it.to_savitax !== false} disabled={locked}
                                onChange={e => setItem(i, 'to_savitax', e.target.checked)} className="accent-[#B3261E] w-4 h-4" />
                              {THUONG_HIEU.ten} thu
                            </label>
                            <label className={'flex items-center gap-1.5 text-[11px] mt-1 cursor-pointer ' +
                              (it.to_savitax !== false && it.tinh_hoa_hong === false ? 'text-amber-700 font-semibold' : 'text-gray-600')}>
                              <input type="checkbox" checked={it.to_savitax !== false && it.tinh_hoa_hong !== false}
                                disabled={locked || it.to_savitax === false}
                                onChange={e => setItem(i, 'tinh_hoa_hong', e.target.checked)} className="accent-[#B3261E] w-4 h-4" />
                              Tính HH KD
                            </label>
                          </td>
                          <td>
                            {!locked && <button onClick={() => setItems(list => list.filter((_, j) => j !== i))}
                              className="text-red-600 text-xs px-2 py-1 rounded-lg hover:bg-red-50">Xoá</button>}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {items.length > 0 && !locked && (
              <div className="flex gap-2 mt-3 flex-wrap">
                <button onClick={addItem} className={btnGhost}>+ Thêm dòng</button>
                <button onClick={fromFees} className={btnGhost}>Dựng lại từ biểu phí</button>
              </div>
            )}
            {thieuLyDo.length > 0 && (
              <p className="text-xs text-red-700 mt-2">Có {thieuLyDo.length} dòng báo khác biểu phí chưa ghi lý do: {thieuLyDo.map(x => x.service).join(', ')}</p>
            )}
            {items.some(it => it.to_savitax !== false && it.tinh_hoa_hong === false) && (
              <p className="text-xs text-amber-800 mt-2">
                Có {items.filter(it => it.to_savitax !== false && it.tinh_hoa_hong === false).length} khoản <b>không tính hoa hồng Phòng Kinh doanh</b> — vẫn thu tiền và vẫn theo dõi công nợ như thường.
              </p>
            )}
            {totals.other.year1 > 0 && (
              <p className="text-xs text-gray-500 mt-2">
                Khoản khách trả thẳng cho bên khác: <span className="num">{fmtMoney(totals.other.once + totals.other.monthly * 12 + totals.other.yearly)}</span> trong 12 tháng đầu — in trên báo giá nhưng không tính doanh số.
              </p>
            )}
          </Card>

          <Card title="Bước 6 · Lưu ý gửi khách hàng">
            <Field label="Mỗi dòng là một gạch đầu dòng trong báo giá (để trống thì bỏ mục này)">
              <textarea rows={5} value={s.notes} disabled={locked} onChange={e => setS('notes', e.target.value)} className={inputCls}
                placeholder="VD: Chưa quyết toán thuế từ 2021 đến nay – toàn bộ nghĩa vụ thuế của 5 năm vẫn đang ở trạng thái mở." />
            </Field>
          </Card>
        </div>

        {/* ── Cột phải: phí + thao tác ── */}
        <div className="xl:col-span-2 space-y-4 xl:sticky xl:top-24">
          <BaoPhiXemTruoc s={s} quoteNo={meta?.quote_no} quoteDate={meta?.quote_date} />
          <div className="s-panel">
            <div className="s-card-h">Tóm tắt phí và căn cứ tính</div>
            <div className="p-4 pb-0 space-y-2">
              {f.lines.map((l, i) => (
                <div key={i} className="flex justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-gray-900">{l.label}{l.yearly ? ' (năm)' : ''}</p>
                    {l.note && <p className="text-xs text-gray-400">{l.note}</p>}
                  </div>
                  <p className="num whitespace-nowrap text-gray-900">{fmtMoney(l.fee)}{l.once ? ' (một lần)' : l.yearly ? '/năm' : '/tháng'}</p>
                </div>
              ))}
            </div>
            <div className="s-total mt-3">
              <p className="text-sm font-bold text-[#2B2118]">Tổng phí hàng tháng</p>
              <p className="num">{fmtMoney(priced.monthlyFinal)}</p>
            </div>
            {/* 3 con số THỰC của báo giá — lấy từ Bước 6, đây là số đi vào doanh số */}
            {items.length > 0 && (
              <div className="px-4 py-3 border-t border-[#E6D9A8] bg-[#FFFBEA]">
                <p className="text-xs font-semibold text-[#B3261E] uppercase tracking-wide mb-1.5">Báo giá thực tế (Bước 4)</p>
                {[['Phí hằng tháng', totals.monthly], ['Thu một lần', totals.once], ['Mỗi năm', totals.yearly]]
                  .filter(([, v]) => v > 0).map(([k, v]) => (
                    <div key={k} className="flex justify-between text-sm"><span className="text-gray-600">{k}</span><span className="num">{fmtMoney(v)}</span></div>
                  ))}
                <div className="flex justify-between text-sm font-semibold border-t border-[#E6D9A8] mt-1 pt-1">
                  <span>Tổng 12 tháng đầu</span><span className="num text-[#B3261E]">{fmtMoney(totals.year1)}</span>
                </div>
              </div>
            )}
            <div className="px-4 pb-4">
            {d.override.on && <p className="text-xs text-gray-500 text-right mt-1">theo biểu phí: {fmtMoney(priced.standardMonthly)}</p>}
            {f.optional.length > 0 && (
              <div className="mt-3 pt-2 border-t border-gray-100">
                <p className="text-xs font-medium text-gray-500 mb-1">Dịch vụ tùy chọn (không cộng vào tổng)</p>
                {f.optional.map((o, i) => (
                  <div key={i} className="flex justify-between gap-3 text-xs text-gray-600"><span>{o.label}</span><span className="num whitespace-nowrap">{fmtMoney(o.fee)}/{o.unit}</span></div>
                ))}
              </div>
            )}
            {f.basis.filter(Boolean).length > 0 && <p className="text-xs text-gray-500 mt-3"><b>Căn cứ:</b> {f.basis.filter(Boolean).join(' ')}</p>}
            {f.warnings.map((w, i) => <p key={i} className="text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1.5 mt-2">⚠ {w}</p>)}

            <p className="text-xs text-gray-500 bg-gray-50 rounded-lg px-2 py-1.5 mt-3">🔒 Mức phí do biểu phí hiện hành quyết định. Muốn báo mức khác thì ghi lý do để quản trị xem khi duyệt.</p>
            {!locked && (
              <div className="mt-3">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={d.override.on} className="accent-[#B3261E]"
                    onChange={e => upd(n => { n.override.on = e.target.checked; if (e.target.checked && !n.override.amount) n.override.amount = priced.standardMonthly; if (!e.target.checked) n.override.reason = '' })} />
                  Đề xuất mức phí khác
                </label>
                {d.override.on && (
                  <div className="space-y-2 mt-2">
                    <Field label="Mức phí đề xuất (đ/tháng)"><NumInput value={d.override.amount} onChange={v => upd(n => { n.override.amount = v })} /></Field>
                    <Field label="Lý do đề xuất *">
                      <textarea rows={2} value={d.override.reason} onChange={e => upd(n => { n.override.reason = e.target.value })} className={inputCls}
                        placeholder="VD: khách hàng cũ giới thiệu, cam kết ký 2 năm." />
                    </Field>
                    <p className="text-xs text-red-700">{APPROVE_OVERRIDE_QUOTES
                      ? 'Báo giá hiện nhãn “Chờ duyệt · giá đề xuất” — quản trị xem lý do trước khi duyệt.'
                      : 'Báo giá hiện nhãn “Giá đề xuất · khác biểu phí” để quản trị biết — vẫn xuất file gửi khách được ngay.'}</p>
                    {(() => {
                      // Cùng quy tắc với printedMonthlyLines (lib/salesDocx.js): phần chênh dồn vào dòng kế toán trọn gói.
                      const baseLine = f.lines.find(l => l.key === 'base')
                      const printed = baseLine ? baseLine.fee + (priced.monthlyFinal - priced.standardMonthly) : null
                      return baseLine && printed >= 0 && printed !== baseLine.fee
                        ? <p className="text-xs text-[#6F6354]">Trên file Word, dòng “Dịch vụ kế toán – thuế trọn gói” in <b className="num">{fmtMoney(printed)}</b>/tháng để các dòng cộng ra đúng tổng.</p>
                        : null
                    })()}
                  </div>
                )}
              </div>
            )}
            {locked && d.override.on && <p className="text-sm mt-3">Đề xuất: <b>{fmtMoney(d.override.amount)}</b> — {d.override.reason}</p>}
            </div>
          </div>

          {/* Quản trị duyệt — mọi báo giá (kể cả đúng biểu phí) phải duyệt mới xuất gửi khách */}
          {!isNew && res.perms.approve && awaitingApproval(savedStatus) && (
            <div className={'rounded-2xl p-4 space-y-2 border ' + (savedStatus === 'pending' ? 'bg-red-50 border-red-200' : 'bg-amber-50 border-amber-200')}>
              <p className="text-sm font-semibold text-[#2B2118]">🔏 Duyệt báo giá để nhân viên xuất gửi khách</p>
              {savedStatus === 'pending' ? (<>
                <p className="text-sm text-red-900">Giá đề xuất khác biểu phí: biểu phí <b className="num">{fmtMoney(meta.standard_monthly)}</b> → đề xuất <b className="num">{fmtMoney(meta.monthly_final)}</b>/tháng</p>
                <p className="text-sm text-red-900">Lý do: {meta.override_reason}</p>
              </>) : (
                <p className="text-sm text-amber-900">Đúng biểu phí: <b className="num">{fmtMoney(meta.monthly_final)}</b>/tháng. Kiểm tra số liệu khảo sát và lưu ý gửi khách trước khi duyệt.</p>
              )}
              <textarea rows={2} value={review} onChange={e => setReview(e.target.value)} placeholder="Ghi chú cho nhân viên (bắt buộc khi từ chối)" className={inputCls} />
              <div className="flex gap-2">
                <button onClick={() => doReview('approve')} disabled={dirty} className={btnPrimary}>Duyệt</button>
                <button onClick={() => doReview('reject')} disabled={dirty} className={btnGhost}>Từ chối</button>
              </div>
            </div>
          )}
          {!isNew && (savedStatus === 'approved' || savedStatus === 'rejected') && (meta.review_note || meta.reviewerName) && (
            <div className={'rounded-2xl p-3 text-sm ' + (savedStatus === 'approved' ? 'bg-blue-50 text-blue-900' : 'bg-gray-100 text-gray-700')}>
              {savedStatus === 'approved' ? 'Đã duyệt' : 'Bị từ chối'}{meta.reviewerName ? ' (' + meta.reviewerName + (meta.reviewed_at ? ', ' + dmyTime(meta.reviewed_at) : '') + ')' : ''}
              {meta.review_note ? ': ' + meta.review_note : ''}
            </div>
          )}

          <div className="s-panel p-4 space-y-3">
            {!locked && (
              <button onClick={save} disabled={saving} className={btnPrimary + ' w-full !py-2.5'}>
                {saving ? 'Đang lưu…' : isNew ? 'Lưu báo giá (hệ thống tự đánh số)' : dirty ? 'Lưu thay đổi' : 'Đã lưu'}
              </button>
            )}
            {!isNew && (
              <button onClick={() => downloadWord(d.id, toast).then(r => { if (r?.drive?.folderUrl) setMeta(m => ({ ...m, drive_folder_url: r.drive.folderUrl })) })}
                disabled={!exportable || !(meta.canEdit || res.perms.approve)} className={btnGhost + ' w-full !py-2.5'}>
                📄 Xuất báo phí Word (biểu mẫu công ty)
              </button>
            )}
            {!isNew && (() => {
              const duoc = exportable && (meta.canEdit || res.perms.approve) && duocHopDong(meta, meta.lead?.stage)
              const capNhat = r => { if (r?.drive?.folderUrl) setMeta(m => ({ ...m, drive_folder_url: r.drive.folderUrl })) }
              return (
                <div>
                  <div className="grid grid-cols-2 gap-2">
                    <button onClick={() => downloadWord(d.id, toast, HD_URL).then(capNhat)} disabled={!duoc} className={btnGhost + ' !py-2.5'}>📝 Hợp đồng Word</button>
                    <button onClick={() => xuatHopDongPdf(d.id, toast).then(capNhat)} disabled={!duoc} className={btnGhost + ' !py-2.5'}>📄 Hợp đồng PDF</button>
                  </div>
                  {exportable && !duocHopDong(meta, meta.lead?.stage) && (
                    <p className="text-xs text-gray-500 mt-1">Chuyển tình trạng khách sang “Chốt báo giá” để xuất hợp đồng {TIEN_TO}MB05.</p>
                  )}
                </div>
              )
            })()}
            {!isNew && !exportable && (
              <p className="text-xs text-gray-500">
                {dirty ? 'Lưu thay đổi trước rồi mới xuất file.'
                  : awaitingApproval(savedStatus) ? 'Báo giá đang chờ quản trị duyệt — duyệt xong mới xuất file gửi khách được.'
                  : savedStatus === 'rejected' ? 'Báo giá bị từ chối — sửa theo ghi chú của quản trị rồi Lưu để gửi duyệt lại.' : ''}
              </p>
            )}
            {!isNew && (
              <Field label="Tình trạng khách">
                <select value={stageKey(meta.lead?.stage)} disabled={!meta.canEdit || !meta.lead} onChange={e => setStage(e.target.value)} className={inputCls}>
                  {STAGES.map(c => <option key={c.k} value={c.k} disabled={needsExport(c.k) && !canExportPrice(savedStatus)}
                    style={{ background: c.hex, color: c.fg }}>{c.label}</option>)}
                </select>
              </Field>
            )}
            <div className="text-xs text-gray-500 border-t border-gray-100 pt-3">
              <p className="font-medium text-gray-700 mb-1">Hồ sơ trên Drive</p>
              {meta.drive_folder_url
                ? <a href={meta.drive_folder_url} target="_blank" rel="noopener noreferrer" className="text-[#B3261E] underline">Mở thư mục báo giá trên Drive</a>
                : meta.driveReady
                  ? <p>Lưu kèm file khảo sát hoặc bấm Xuất Word — hệ thống tự tạo thư mục <i>DD-MM-YY_Tên công ty</i> trong “1. BÁO GIÁ” và nộp file.</p>
                  : <p className="text-amber-700">Chưa cấu hình kết nối Google Drive — file chưa tự nộp được, tạm thời tải về và nộp tay vào thư mục <i>DD-MM-YY_Tên công ty</i>.</p>}
              {(meta.driveRootUrl || res.driveRootUrl) && (
                <a href={meta.driveRootUrl || res.driveRootUrl} target="_blank" rel="noopener noreferrer" className="block mt-1 text-[#B3261E] underline">Mở thư mục Drive chung của phòng</a>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
