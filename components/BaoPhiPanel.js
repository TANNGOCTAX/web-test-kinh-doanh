'use client'
// Bước 3 của báo giá: chọn KHUÔN báo phí của công ty và các câu hỏi thu thập riêng của từng khuôn
// (đúng như form "Lập báo phí" của bộ báo phí). Tính phí + dựng Word do bộ báo phí gốc làm (cầu nối Python).
import { useEffect, useRef, useState } from 'react'
import { Field, inputCls } from '@/app/sales/_ui'
import { KHUON } from '@/lib/baogiaTnt'

const MST_STATUS = [['hoat_dong', 'Đang hoạt động'], ['tam_ngung', 'Tạm ngừng'], ['chua_hoan_tat', 'Chưa hoàn tất thủ tục về thuế'], ['bi_khoa', 'Bị khóa mã số thuế']]
const BOOKKEEPER = [['tan_ngoc', 'Công ty (đơn vị báo phí)'], ['tu_lam', 'Quý khách tự làm'], ['don_vi_khac', 'Đơn vị khác']]
const SECTOR = [['DV', 'Dịch vụ'], ['TM', 'Thương mại'], ['SX', 'Sản xuất, xây dựng']]
const tg = (on) => 'flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer ' + (on ? 'border-[#B3261E] bg-[#FBF0C4] text-[#B3261E] font-medium' : 'border-[#E6D9A8] bg-white text-gray-700')

export default function BaoPhiPanel({ s, upd, locked }) {
  const bp = s.bp || { form: 'k3_ketoan', data: {}, result: null }
  const form = bp.form, d = bp.data || {}
  const [cat, setCat] = useState(null)
  const [busy, setBusy] = useState(false)
  const updRef = useRef(upd); updRef.current = upd
  const sRef = useRef(s); sRef.current = s

  useEffect(() => { fetch('/api/admin/sales/baophi').then(r => r.json()).then(setCat).catch(() => {}) }, [])

  // sửa dữ liệu khuôn → xóa kết quả cũ → tự tính lại
  const set = (k, v) => upd(n => { const b = n.survey.bp || { form: 'k3_ketoan', data: {} }; b.data = { ...(b.data || {}), [k]: v }; b.result = null; n.survey.bp = b })
  const setForm = f => upd(n => { n.survey.bp = { form: f, data: f === bp.form ? (n.survey.bp?.data || {}) : {}, result: null } })
  const items = d.items && d.items.length ? d.items : [{}]
  const setItems = fn => { const a = items.map(x => ({ ...x })); fn(a); set('items', a) }

  // Tự tính khi chưa có kết quả (các khuôn không phải Khuôn 3), chờ người dùng gõ xong
  const need = form !== 'k3_ketoan' && !bp.result
  const key = JSON.stringify([form, d, s.company, s.mst, s.contact, s.phone])
  useEffect(() => {
    if (!need) return
    let dead = false   // kết quả của lần gõ cũ không được ghi đè lần mới
    const t = setTimeout(async () => {
      setBusy(true)
      try {
        const r = await fetch('/api/admin/sales/baophi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ survey: sRef.current }) })
        const j = await r.json()
        if (dead) return
        updRef.current(n => { if (n.survey.bp) n.survey.bp.result = r.ok ? j : { status: 'hoi', hoi: [j.error || 'Chưa tính được'] } })
      } catch { if (!dead) updRef.current(n => { if (n.survey.bp) n.survey.bp.result = { status: 'hoi', hoi: ['Không gọi được bộ báo phí'] } }) }
      setBusy(false)
    }, 700)
    return () => { dead = true; clearTimeout(t) }
  }, [need, key])

  const I = (k, label, o = {}) => (
    <Field label={label} hint={o.hint} className={o.span ? 'sm:col-span-2' : ''}>
      <input type={o.type || 'text'} step={o.step} value={d[k] ?? ''} disabled={locked} placeholder={o.ph} onChange={e => set(k, e.target.value)} className={inputCls} />
    </Field>
  )
  const S = (k, label, opts, blank = 'Chưa rõ') => (
    <Field label={label}>
      <select value={d[k] ?? ''} disabled={locked} onChange={e => set(k, e.target.value)} className={inputCls}>
        <option value="">{blank}</option>{opts.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </Field>
  )
  const C = (k, label) => (
    <label className={tg(!!d[k])}><input type="checkbox" checked={!!d[k]} disabled={locked} onChange={e => set(k, e.target.checked)} className="accent-[#B3261E]" />{label}</label>
  )
  const H = t => <p className="sm:col-span-3 text-xs font-semibold text-gray-500 uppercase tracking-wide -mb-1">{t}</p>

  const r = bp.result
  return (
    <div className="mt-4 space-y-4">
      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Thông tin làm căn cứ tính phí (điền vào mục 1 của báo phí)</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {S('mst_status', 'Tình trạng mã số thuế', MST_STATUS)}
        {S('bookkeeper', 'Người thực hiện sổ sách các kỳ trên', BOOKKEEPER)}
        {form !== 'lk' && I('years', 'Các kỳ chưa quyết toán / thuộc phạm vi kiểm tra (số năm)', { type: 'number' })}
        {I('contract_no', 'Số hợp đồng dịch vụ thường xuyên với công ty (nếu có)')}
        {form !== 'k3_ketoan' && S('sector', 'Ngành nghề', SECTOR)}
        {form !== 'k3_ketoan' && I('revenue', 'Doanh thu năm (đồng)', { type: 'number' })}
        {form !== 'k3_ketoan' && I('invoices', 'Số hóa đơn mỗi tháng', { type: 'number' })}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {!['sosach', 'lk'].includes(form) && C('contract', 'Khách có hợp đồng dịch vụ thường xuyên với công ty')}
        {form !== 'sosach' && C('no_revenue', 'Không phát sinh doanh thu')}
      </div>

      {form === 'k3_ketoan' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {H('Khuôn 3: số liệu quy mô nhập ở phần trên; thêm các mục sau')}
          {I('discount_pctg1', 'Giảm giá Gói 1 (%)', { type: 'number', step: '0.5' })}
          {I('discount_pctg2', 'Giảm giá Gói 2 (%)', { type: 'number', step: '0.5' })}
          <div className="grid gap-2">{C('under_inspection', 'Đang bị thanh tra, kiểm tra')}{C('other_unit_periods', 'Có kỳ do đơn vị khác làm')}</div>
        </div>
      )}

      {(form === 'k1' || form === 'k2') && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Dịch vụ{form === 'k1' ? ' (Khuôn 1: đúng 1 dịch vụ)' : ''}</p>
          {items.map((it, i) => {
            const sv = (cat?.services || []).find(x => x.code === it.code) || {}
            return (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl border border-[#E6D9A8] bg-[#FFFBEA]">
                <Field label="Dịch vụ" className="sm:col-span-3">
                  <select value={it.code || ''} disabled={locked} onChange={e => setItems(a => { a[i] = { code: e.target.value } })} className={inputCls}>
                    <option value="">— chọn dịch vụ —</option>
                    {(cat?.services || []).map(x => <option key={x.code} value={x.code}>{x.code} · {x.name}{x.price ? ' · ' + Number(x.price).toLocaleString('vi-VN') : x.table === 'bhxh_monthly' ? ' · theo số lao động' : ''}</option>)}
                  </select>
                </Field>
                {sv.param === 'people' && <Field label="Số lao động / người"><input type="number" min="0" value={it.people ?? ''} disabled={locked} onChange={e => setItems(a => { a[i].people = e.target.value })} className={inputCls} /></Field>}
                {sv.param === 'contracts' && <Field label="Số hợp đồng"><input type="number" min="0" value={it.contracts ?? ''} disabled={locked} onChange={e => setItems(a => { a[i].contracts = e.target.value })} className={inputCls} /></Field>}
                {sv.param === 'codes' && <Field label="Số mã ngành"><input type="number" min="0" value={it.codes ?? ''} disabled={locked} onChange={e => setItems(a => { a[i].codes = e.target.value })} className={inputCls} /></Field>}
                {sv.variants?.length > 0 && <Field label="Loại"><select value={it.variant ?? ''} disabled={locked} onChange={e => setItems(a => { a[i].variant = e.target.value })} className={inputCls}><option value="">—</option><option value="nam_hien_tai">Năm hiện tại</option><option value="nam_cu">Năm cũ</option></select></Field>}
                {sv.manual && <Field label="Phát sinh thêm hồ sơ (đồng)" hint="Từ 500.000 đến 1.000.000"><input type="number" min="0" step="1000" value={it.extra ?? ''} disabled={locked} onChange={e => setItems(a => { a[i].extra = e.target.value })} className={inputCls} /></Field>}
                <Field label="Giảm giá (%)" hint="Để trống nếu không giảm"><input type="number" min="0" max="100" step="0.5" value={it.discount_pct ?? ''} disabled={locked} onChange={e => setItems(a => { a[i].discount_pct = e.target.value })} className={inputCls} /></Field>
                {form === 'k2' && items.length > 1 && !locked && <button type="button" onClick={() => setItems(a => { a.splice(i, 1) })} className="text-sm text-[#B3261E] underline self-end pb-2 text-left">Bỏ dòng này</button>}
              </div>
            )
          })}
          {form === 'k2' && !locked && <button type="button" onClick={() => setItems(a => { a.push({}) })} className="s-btn-ghost px-3 py-1.5 rounded-lg border border-[#B3261E] text-[#B3261E] text-sm">+ Thêm dịch vụ</button>}
        </div>
      )}

      {form === 'sosach' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {I('monthly_fee', 'Phí tháng (đồng)', { type: 'number', step: '1000', hint: 'Có hợp đồng: phí đang trả · vãng lai: phí Gói 2 theo bậc và ngành' })}
          {I('months', 'Số tháng', { type: 'number', ph: '12' })}
          {I('pct3', 'Tỷ lệ cấp độ 3 (0,7 đến 1)', { type: 'number', step: '0.05', hint: 'Chuyên viên chọn theo mức độ phải sửa' })}
          {I('manual1', 'Cấp độ 1 vãng lai (đồng)', { type: 'number', step: '500000', hint: 'Từ 5.000.000 đến 10.000.000' })}
          {S('chon_cap', 'Cấp độ khách đồng ý (tính vào doanh số)', [['1', 'Cấp độ 1 — Chuẩn hóa'], ['2', 'Cấp độ 2 — Rà soát'], ['3', 'Cấp độ 3 — Khắc phục, hoàn thiện']], 'Chưa chốt')}
          <div className="sm:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-2">{C('contract', 'Khách đang có hợp đồng dịch vụ thường xuyên')}{C('no_revenue', 'Năm không phát sinh doanh thu')}</div>
        </div>
      )}

      {form === 'lk' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {H('Dịch vụ khởi phát (tầng 1)')}
            <Field label="Dịch vụ *">
              <select value={d.lk_service ?? 'GTH1'} disabled={locked} onChange={e => set('lk_service', e.target.value)} className={inputCls}>
                <option value="GTH1">Giải thể doanh nghiệp — 12.000.000</option><option value="TD09">Đổi địa chỉ khác cơ quan thuế — 5.000.000</option><option value="KPM1">Khôi phục mã số thuế — 15.000.000</option>
              </select>
            </Field>
            {C('contract', 'Khách có hợp đồng dịch vụ thường xuyên')}
            {H('Tầng 2 — làm việc với cơ quan thuế')}
            {I('years', 'Số năm bị quyết toán/kiểm tra *', { type: 'number' })}
            {C('bump', 'Nâng một bậc (FDI/liên kết/XNK/ưu đãi, kỳ do đơn vị khác làm, từ hai sắc thuế)')}
            {H('Tầng 3 — sổ sách kế toán')}
            {S('tier3_level', 'Cấp độ', [['1', '1 — Chuẩn hóa'], ['2', '2 — Rà soát'], ['3', '3 — Khắc phục, hoàn thiện']], 'Chưa chốt (để trống)')}
            {I('monthly_fee', 'Phí tháng (đồng)', { type: 'number', step: '1000' })}
            {I('months', 'Số tháng', { type: 'number', ph: '12' })}
            {I('pct3', 'Tỷ lệ cấp độ 3 (0,7 đến 1)', { type: 'number', step: '0.05' })}
            {I('manual1', 'Cấp độ 1 vãng lai (đồng)', { type: 'number', step: '500000' })}
          </div>
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Khi nào thực hiện (bắt buộc chọn)</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {(d.tier3_level ? ['1', '2', '3'] : ['1', '2']).map(t => (
              <div key={t} className="space-y-1.5"><b className="text-sm">Tầng {t}</b>
                {[['ngay', 'Thực hiện ngay'], ['phat_sinh', 'Phát sinh khi cơ quan thuế tiến hành']].map(([v, n]) => (
                  <label key={v} className={tg((d.timing || {})[t] === v)}><input type="radio" name={'timing' + t} checked={(d.timing || {})[t] === v} disabled={locked} onChange={() => set('timing', { ...(d.timing || {}), [t]: v })} className="accent-[#B3261E]" />{n}</label>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {form === 'thanhlap' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {S('chon_goi', 'Gói khách đồng ý (tính vào doanh số)', [['CO_BAN', 'Gói Cơ bản'], ['KHOI_NGHIEP', 'Gói Khởi nghiệp'], ['DOC_LAP', 'Gói Độc lập']], 'Chưa chốt')}
          {C('rush', 'Dịch vụ nhanh 05–07 ngày làm việc (+2.000.000, chưa gồm thuế)')}
          {H('Ưu đãi sau thành lập (không bắt buộc)')}
          {S('uudai_sector', 'Ngành dự kiến', SECTOR, 'Không ghi ưu đãi')}
          {I('uudai_invoices', 'Số hóa đơn dự kiến/tháng', { type: 'number' })}
          {I('uudai_revenue', 'Doanh thu dự kiến (tỷ)', { type: 'number', step: '0.1' })}
          {C('commit12', 'Khách cam kết ký hợp đồng 12 tháng')}
        </div>
      )}

      {form === 'tamngung' && <p className="text-sm text-gray-600">Khuôn tạm ngưng có giá in sẵn (1.200.000 và theo dõi 2.000.000/năm). Chỉ cần thông tin khách hàng.</p>}

      <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Thông tin báo phí</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {I('so_bao_phi', 'Số báo phí', { ph: 'mm.dd_STT – BP.TN', hint: 'Để trống thì lấy số báo giá tự đánh' })}
        {I('ngay_phat_hanh', 'Ngày phát hành', { type: 'date', hint: 'Hiệu lực tự tính +20 ngày' })}
        {I('thoi_gian_thuc_hien', 'Thời gian thực hiện (ngày làm việc)', { type: 'number' })}
        {I('nv_name', 'Người phụ trách')}
        {I('nv_phone', 'Điện thoại người phụ trách')}
        {form !== 'tamngung' && (
          <Field label="Ưu đãi ghi trên báo phí (nếu có)"><input value={(d.uu_dai || [''])[0] || ''} disabled={locked} onChange={e => set('uu_dai', [e.target.value])} className={inputCls} /></Field>
        )}
      </div>
      {C('cap_duyet_so_bo', 'In dòng đỏ BẢN SƠ BỘ — CHỜ DUYỆT (khi báo phí từ Cấp 2)')}

      {form !== 'k3_ketoan' && (
        <div className="rounded-xl border border-[#E6D9A8] bg-white p-3 text-sm">
          {busy || !r ? <span className="text-gray-500">Đang tính phí theo bảng giá…</span>
            : r.status !== 'ok' ? <div className="text-[#B3261E]"><b>Cần bổ sung hoặc xác nhận trước khi tính phí:</b><ul className="list-disc ml-5">{(r.hoi || []).map((m, i) => <li key={i}>{m}</li>)}</ul></div>
            : <div><b>Kết quả: {r.tong_text}</b>{r.approval && <div className="text-gray-600">Cấp duyệt {r.approval.level}: {r.approval.approver}</div>}
              {(r.warnings || []).length > 0 && <ul className="list-disc ml-5 text-amber-800">{r.warnings.map((m, i) => <li key={i}>{m}</li>)}</ul>}</div>}
        </div>
      )}
    </div>
  )
}

export function ChonKhuon({ s, upd, locked, inputCls: cls }) {
  const f = s.bp?.form || 'k3_ketoan'
  return (
    <label className="block mb-3">
      <span className="block text-sm font-medium mb-1">Loại báo phí (khuôn của công ty)</span>
      <select value={f} disabled={locked} onChange={e => upd(n => { const nf = e.target.value; n.survey.bp = { form: nf, data: nf === (n.survey.bp?.form || 'k3_ketoan') ? (n.survey.bp?.data || {}) : {}, result: null } })} className={cls}>
        {Object.entries(KHUON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
      </select>
    </label>
  )
}
