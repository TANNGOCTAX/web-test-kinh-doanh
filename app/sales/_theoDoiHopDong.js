'use client'
// Tab "Theo dõi hợp đồng" của trang Báo giá (đề xuất Phòng Kinh doanh 04/11/2026, "Sửa 3").
// Hợp đồng ĐÃ CHỐT hiện ở đây: cần thu bao nhiêu, khách đã trả bao nhiêu, tháng nào, còn lại bao nhiêu.
//
// Số CẦN THU không nhập tay — app tính từ bảng khoản phí của báo giá (trackContract), nên hợp đồng
// có phí tháng tự sinh kỳ mới mỗi tháng và không bao giờ lệch với báo giá đã gửi khách.
// Người lập nhập SỐ TIỀN VỀ TÀI KHOẢN (đã gồm VAT), app tự chia ra số chưa VAT để tính doanh số.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { trackContract, netFromGross, grossFromNet, revenueInMonth, collectedInMonth, VAT_DEFAULT } from '@/lib/salesContract'
import { monthVN } from '@/lib/salesItems'
import { api, fmt, fmtMoney, Modal, Field, NumInput, MonthInput, StatCard, inputCls, btnPrimary, btnGhost } from './_ui'

const mmyyyy = m => (m && m.length === 7 ? m.slice(5) + '/' + m.slice(0, 4) : '—')
const VATS = [0, 5, 8, 10]

export default function TheoDoiHopDong({ toast }) {
  const [res, setRes] = useState(null)
  const [loading, setLoading] = useState(true)
  const [upto, setUpto] = useState(monthVN())
  const [qText, setQText] = useState('')
  const [form, setForm] = useState(null)   // { quote, month, payment? }

  const load = useCallback(async () => {
    const r = await api('/api/admin/sales/payments')
    if (!r.ok) { toast(r.data.error || 'Không tải được danh sách hợp đồng', true); setLoading(false); return }
    setRes(r.data); setLoading(false)
  }, [toast])
  useEffect(() => { const chay = async () => { await load() }; chay() }, [load])

  const rows = useMemo(() => {
    if (!res) return []
    const needle = qText.trim().toLowerCase()
    return (res.contracts || [])
      .filter(c => !needle || [c.quote_no, c.company_name, c.author_name].join(' ').toLowerCase().includes(needle))
      .map(c => ({ ...c, track: trackContract({ items: c.items, payments: c.payments, upto, chiKyKinhDoanh: true }) }))
  }, [res, qText, upto])

  const tong = useMemo(() => rows.reduce((a, c) => ({
    canThu: a.canThu + c.track.canThu, daThu: a.daThu + c.track.daThu, conLai: a.conLai + c.track.conLai,
  }), { canThu: 0, daThu: 0, conLai: 0 }), [rows])
  // Hai số KHÁC NHAU, đừng gộp:
  //   thuTrongThang — mọi tiền về trong tháng (công nợ)
  //   doanhSo       — phần tính cho nhân viên kinh doanh: phí hằng tháng CHỈ kỳ đầu tiên,
  //                   khoản một lần / mỗi năm tính hết (anh chốt 21/11/2026).
  const { doanhSo, thuTrongThang } = useMemo(() => {
    let ds = 0, thu = 0
    for (const c of res?.contracts || []) {
      const map = new Map([[c.id, c.items || []]])
      ds += revenueInMonth(c.payments || [], upto, map)
      thu += collectedInMonth(c.payments || [], upto)
    }
    return { doanhSo: ds, thuTrongThang: thu }
  }, [res, upto])

  const xoa = async (p, ten) => {
    if (!window.confirm('Xoá lần thu ' + fmtMoney(p.gross) + ' của ' + ten + '? Doanh số tháng ' + mmyyyy(p.paid_month) + ' sẽ giảm theo.')) return
    const r = await api('/api/admin/sales/payments?id=' + p.id, { method: 'DELETE' })
    if (!r.ok) { toast(r.data.error || 'Chưa xoá được', true); return }
    toast('Đã xoá lần thu'); load()
  }

  if (loading) return <div className="s-panel py-12 text-center text-sm text-gray-400">Đang tải hợp đồng…</div>
  if (!res) return null
  if (!res.ready) {
    return (
      <div className="s-panel py-10 px-6 text-center">
        <p className="text-sm text-gray-700 font-medium">Chưa cài bảng theo dõi hợp đồng</p>
        <p className="text-xs text-gray-500 mt-1">Chạy file <b>sql/54_sales_contract_payments.sql</b> trên Supabase rồi tải lại trang.</p>
      </div>
    )
  }

  return (
    <>
      <div className="s-filter">
        <input value={qText} onChange={e => setQText(e.target.value)} placeholder="Tìm số hợp đồng, tên công ty, người lập…"
          className="s-input !w-auto flex-1 min-w-[260px]" />
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-gray-500">Tính kỳ thu tới tháng</span>
          <MonthInput value={upto} onChange={setUpto} className="s-input !py-1.5" />
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
        <StatCard label="Hợp đồng theo dõi" value={rows.length} foot={'tính tới ' + mmyyyy(upto)} tone="red" />
        <StatCard label="Cần thu" value={fmt(tong.canThu)} unit="đ" foot="phần của Phòng KD · chưa VAT" tone="amb" />
        <StatCard label="Đã thu" value={fmt(tong.daThu)} unit="đ" foot={tong.canThu ? Math.round(tong.daThu * 100 / tong.canThu) + '% số cần thu' : '—'} tone="grn" />
        <StatCard label="Còn thiếu" value={fmt(Math.max(0, tong.conLai))} unit="đ"
          foot={tong.conLai > 0 ? rows.filter(c => c.track.conLai > 0).length + ' hợp đồng chưa thu đủ' : 'đã thu đủ phần của Phòng KD'} tone="blue" />
        <StatCard label={'Doanh số KD tháng ' + mmyyyy(upto)} value={fmt(doanhSo)} unit="đ"
          foot={thuTrongThang > doanhSo ? 'tiền về ' + fmt(thuTrongThang) + ' đ · phí tháng từ kỳ 2 không tính' : 'phí tháng chỉ tính kỳ đầu'} tone="gold" />
      </div>

      <div className="s-panel">
        {!rows.length ? (
          <div className="py-12 text-center">
            <p className="text-sm text-gray-500">Chưa có hợp đồng nào để theo dõi</p>
            <p className="text-xs text-gray-400 mt-1">Hợp đồng tự vào đây khi tình trạng khách chuyển sang <b>Chốt hợp đồng</b> và báo giá đã tách dòng phí.</p>
          </div>
        ) : (
          <div className="s-scroll">
            <table className="s-tbl">
              <thead>
                <tr>
                  <th>STT</th>
                  <th className="l">Hợp đồng – Khách hàng</th>
                  <th>Kỳ phí</th>
                  <th>Cần thu</th>
                  <th>Đã thu</th>
                  <th>Còn lại</th>
                  <th>Tình trạng</th>
                  <th className="l">Các lần tiền về</th>
                  <th></th>
                </tr>
              </thead>
              {rows.map((c, i) => (
                <tbody key={c.id} className="border-t-2 border-[#E6D9A8]">
                  <tr className="bg-[#F3F8FC]">
                    <td className="font-semibold num">{i + 1}</td>
                    <td className="l min-w-[240px]">
                      <p className="font-semibold text-gray-900">{c.company_name || '—'}</p>
                      <p className="text-xs text-gray-500">BG <span className="num">{c.quote_no}</span>{c.author_name ? ' · ' + c.author_name : ''}</p>
                    </td>
                    <td className="text-xs text-gray-500">Tổng</td>
                    <td className="num font-semibold">{fmtMoney(c.track.canThu)}</td>
                    <td className="num font-semibold text-emerald-700">{fmtMoney(c.track.daThu)}</td>
                    <td className={'num font-semibold ' + (c.track.conLai > 0 ? 'text-red-700' : 'text-gray-400')}>{fmtMoney(c.track.conLai)}</td>
                    <td><TinhTrang due={c.track.canThu} paid={c.track.daThu} /></td>
                    <td className="l text-xs text-gray-500">{c.payments.length ? c.payments.length + ' lần thu' : 'chưa thu lần nào'}</td>
                    <td></td>
                  </tr>
                  {!c.track.kys.length && (
                    <tr>
                      <td></td>
                      <td colSpan={7} className="l text-xs text-amber-800 bg-amber-50">
                        Báo giá này chưa tách dòng phí nên chưa biết cần thu bao nhiêu — mở báo giá <b className="num">{c.quote_no}</b>,
                        dựng <b>Bước 5 · Bảng khoản phí</b> rồi quay lại đây.
                      </td>
                      <td></td>
                    </tr>
                  )}
                  {c.track.kyPhongKhac > 0 && (
                    <tr>
                      <td></td>
                      <td colSpan={7} className="l text-[11px] text-gray-500">
                        Còn {c.track.kyPhongKhac} kỳ phí hằng tháng do <b>phòng nghiệp vụ</b> thu — không thuộc nhiệm vụ Phòng Kinh doanh nên không tính vào cần thu / còn thiếu ở đây.
                      </td>
                      <td></td>
                    </tr>
                  )}
                  {c.track.kys.map(k => (
                    <tr key={k.month}>
                      <td></td>
                      <td></td>
                      <td className="num whitespace-nowrap">{mmyyyy(k.month)}</td>
                      <td className="num">
                        {fmtMoney(k.due)}
                        {k.dueAll > k.due && (
                          <p className="text-[11px] font-normal text-gray-400">
                            phòng nghiệp vụ thu thêm {fmtMoney(k.dueAll - k.due)}
                          </p>
                        )}
                      </td>
                      <td className="num text-emerald-700">{k.paid ? fmtMoney(k.paid) : <span className="text-gray-300">—</span>}</td>
                      <td className={'num ' + (k.left > 0 ? 'text-red-700' : 'text-gray-400')}>{fmtMoney(k.left)}</td>
                      <td><TinhTrang due={k.due} paid={k.paid} /></td>
                      <td className="l min-w-[260px]">
                        {!k.payments.length ? <span className="text-xs text-gray-400">—</span> : (
                          <div className="flex flex-col gap-1">
                            {k.payments.map(p => (
                              <div key={p.id} className="flex items-center gap-1.5 flex-wrap text-xs">
                                <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 num">{fmtMoney(p.gross)}</span>
                                <span className="text-gray-500">về {mmyyyy(p.paid_month)}</span>
                                <span className="text-gray-400">VAT {fmt(p.vat_rate)}% → <b className="num">{fmtMoney(p.net)}</b></span>
                                {c.canEdit && (
                                  <>
                                    <button onClick={() => setForm({ quote: c, month: k.month, payment: p })} className="text-[#B3261E] hover:underline">Sửa</button>
                                    <button onClick={() => xoa(p, c.company_name)} className="text-red-600 hover:underline">Xoá</button>
                                  </>
                                )}
                                {p.note && <span className="text-gray-400 italic">{p.note}</span>}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="whitespace-nowrap">
                        {c.canEdit && (
                          <button onClick={() => setForm({ quote: c, month: k.month, left: k.left })}
                            className="text-xs px-2.5 py-1 rounded-lg border border-[#B3261E] text-[#B3261E] hover:bg-[#FBF0C4]">＋ Thêm lần thu</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
              <tbody>
                <tr className="s-sum">
                  <td></td>
                  <td className="l">TỔNG CỘNG {rows.length} hợp đồng</td>
                  <td></td>
                  <td className="num">{fmtMoney(tong.canThu)}</td>
                  <td className="num text-emerald-800">{fmtMoney(tong.daThu)}</td>
                  <td className={'num ' + (tong.conLai > 0 ? 'text-red-800' : 'text-gray-500')}>{fmtMoney(tong.conLai)}</td>
                  <td colSpan={3} className="l text-xs">Doanh số KD tháng {mmyyyy(upto)}: <span className="num">{fmtMoney(doanhSo)}</span></td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {form && (
        <FormLanThu form={form} staff={res.staff || []} perms={res.perms} toast={toast}
          onClose={() => setForm(null)} onSaved={() => { setForm(null); load() }} />
      )}
    </>
  )
}

// Nhãn màu cho một kỳ / một hợp đồng: xanh = thu đủ, đỏ = còn thiếu, xám = chưa thu đồng nào.
function TinhTrang({ due, paid }) {
  const con = (Number(due) || 0) - (Number(paid) || 0)
  const [nhan, cls] = !paid ? ['Chưa thu', 'bg-gray-100 text-gray-600 border-gray-200']
    : con > 0 ? ['Còn thiếu', 'bg-red-50 text-red-800 border-red-200']
      : con < 0 ? ['Thu dư', 'bg-amber-50 text-amber-800 border-amber-200']
        : ['Đủ', 'bg-emerald-50 text-emerald-800 border-emerald-200']
  return <span className={'text-xs px-2.5 py-0.5 rounded-full border whitespace-nowrap ' + cls}>{nhan}</span>
}

// Hộp ghi một lần tiền về. Nhập số tiền VỀ TÀI KHOẢN (đã gồm VAT) — số chưa VAT hiện ngay bên dưới
// để người lập đối chiếu trước khi lưu.
function FormLanThu({ form, staff, perms, toast, onClose, onSaved }) {
  const p = form.payment
  const [d, setD] = useState({
    due_month: p?.due_month || form.month,
    paid_month: p?.paid_month || monthVN(),
    gross: p ? Number(p.gross) || 0 : 0,
    vat_rate: p ? Number(p.vat_rate) : VAT_DEFAULT,
    staff_id: p?.staff_id || form.quote.author_id || '',
    note: p?.note || '',
  })
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setD(o => ({ ...o, [k]: v }))
  const net = netFromGross(d.gross, d.vat_rate)
  const goiY = form.left > 0 ? grossFromNet(form.left, d.vat_rate) : 0

  const luu = async () => {
    if (!d.gross) { toast('Chưa nhập số tiền về tài khoản', true); return }
    setSaving(true)
    const body = { ...d, quote_id: form.quote.id, ...(p ? { id: p.id } : {}) }
    const r = await api('/api/admin/sales/payments', { method: p ? 'PATCH' : 'POST', body })
    setSaving(false)
    if (!r.ok) { toast(r.data.error || 'Chưa lưu được lần thu', true); return }
    toast(p ? 'Đã sửa lần thu' : 'Đã ghi ' + fmtMoney(d.gross) + ' cho ' + (form.quote.company_name || 'khách'))
    onSaved()
  }

  return (
    <Modal title={(p ? 'Sửa lần thu — ' : 'Thêm lần thu — ') + (form.quote.company_name || '')} onClose={onClose}
      footer={<>
        <button onClick={onClose} className={btnGhost}>Hủy</button>
        <button onClick={luu} disabled={saving} className={btnPrimary}>{saving ? 'Đang lưu…' : 'Lưu lần thu'}</button>
      </>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kỳ phí" hint="khoản này trả cho tháng nào">
          <MonthInput value={d.due_month} onChange={v => set('due_month', v)} />
        </Field>
        <Field label="Tháng tiền về" hint="tính doanh số tháng này">
          <MonthInput value={d.paid_month} onChange={v => set('paid_month', v)} />
        </Field>
      </div>
      <Field label="Số tiền về tài khoản (đã gồm VAT)" className="mt-3">
        <NumInput value={d.gross} onChange={v => set('gross', v)} />
      </Field>
      {goiY > 0 && (
        <button onClick={() => set('gross', goiY)} className="mt-1 text-xs text-[#B3261E] hover:underline">
          Khách trả nốt phần còn thiếu: {fmtMoney(goiY)} (còn {fmtMoney(form.left)} chưa VAT)
        </button>
      )}
      <Field label="Thuế suất GTGT" hint="app chia ra số chưa VAT để tính doanh số" className="mt-3">
        <select value={d.vat_rate} onChange={e => set('vat_rate', Number(e.target.value))} className={inputCls}>
          {VATS.map(v => <option key={v} value={v}>{v}%</option>)}
        </select>
      </Field>
      <div className="mt-3 rounded-xl px-4 py-3 bg-[#F3F8FC] border border-[#E6D9A8] flex items-center justify-between">
        <span className="text-sm text-gray-600">Đã thu (chưa VAT) — số tính doanh số</span>
        <span className="num text-lg font-semibold" style={{ color: '#B3261E' }}>{fmtMoney(net)}</span>
      </div>
      {perms.all && staff.length > 0 && (
        <Field label="Người hưởng doanh số" hint="mặc định là người lập báo giá" className="mt-3">
          <select value={d.staff_id || ''} onChange={e => set('staff_id', e.target.value)} className={inputCls}>
            <option value="">— chọn nhân viên —</option>
            {staff.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        </Field>
      )}
      <Field label="Ghi chú" hint="không bắt buộc" className="mt-3">
        <input value={d.note} onChange={e => set('note', e.target.value)} className={inputCls}
          placeholder="VD: chuyển khoản VCB ngày 05/11, khách xin trả nốt cuối tháng…" />
      </Field>
    </Modal>
  )
}
