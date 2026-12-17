'use client'
// Bảng báo phí gửi khách: xem trước ĐÚNG biểu mẫu Word của công ty (dựng từ chính file sẽ xuất), cập nhật khi đổi số liệu.
import { useEffect, useRef, useState } from 'react'

export default function BaoPhiXemTruoc({ s, quoteNo, quoteDate }) {
  const [st, setSt] = useState({ busy: true })
  const [lon, setLon] = useState(false)
  const [tai, setTai] = useState('')
  const taiVe = async () => {
    setTai('Đang dựng file…')
    try {
      const r = await fetch('/api/admin/sales/baophi/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ survey: sRef.current, quote_no: quoteNo, quote_date: quoteDate, export: true }) })
      const j = await r.json()
      if (!r.ok) return setTai(j.error || 'Chưa tải được file')
      const bin = atob(j.base64), by = new Uint8Array(bin.length)
      for (let i = 0; i < bin.length; i++) by[i] = bin.charCodeAt(i)
      const url = URL.createObjectURL(new Blob([by], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }))
      const a = document.createElement('a'); a.href = url; a.download = j.fileName; document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 5000); setTai('Đã tải: ' + j.fileName)
    } catch { setTai('Không tải được file') }
  }
  const sRef = useRef(s); sRef.current = s
  const key = JSON.stringify([s.bp?.form, s.bp?.data, s.company, s.mst, s.contact, s.phone, s.sector, s.invIn, s.invOut, s.revenueYear, s.laborBh, s.banks, s.warehouses,
    s.fdi, s.xnk, s.customs, s.fx, s.related, s.incentive, s.invBac, s.revBac, quoteNo, quoteDate])
  useEffect(() => {
    let dead = false
    setSt(p => ({ ...p, busy: true }))
    const t = setTimeout(async () => {
      try {
        const r = await fetch('/api/admin/sales/baophi/preview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ survey: sRef.current, quote_no: quoteNo, quote_date: quoteDate }) })
        const j = await r.json()
        if (!dead) setSt(r.ok ? j : { error: j.error || 'Chưa dựng được bản xem trước' })
      } catch { if (!dead) setSt({ error: 'Không gọi được bộ báo phí' }) }
    }, 900)
    return () => { dead = true; clearTimeout(t) }
  }, [key])

  const doc = st.html ? '<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#d9d9d9}' + st.css + '</style><body>' + st.html +
    '<script>function fit(){var d=document.querySelector(".docview");var w=+d.dataset.w+28;document.body.style.zoom=Math.min(1,innerWidth/w)}fit();addEventListener("resize",fit)</script>' : ''
  return (
    <div className="s-panel">
      <div className="s-card-h flex items-center justify-between">
        <span>Báo phí gửi khách (biểu mẫu công ty)</span>
        <button type="button" onClick={() => setLon(v => !v)} className="text-xs font-semibold underline">{lon ? 'Thu nhỏ' : 'Xem lớn'}</button>
      </div>
      <div className="p-3">
        {st.busy && !st.html ? <p className="text-sm text-gray-500 py-6 text-center">Đang dựng biểu mẫu báo phí…</p>
          : st.error ? <p className="text-sm text-[#B3261E]">{st.error}</p>
          : st.status && st.status !== 'ok' ? <div className="text-sm text-[#B3261E]"><b>Chưa dựng được báo phí — cần bổ sung:</b><ul className="list-disc ml-5">{(st.hoi || []).map((m, i) => <li key={i}>{m}</li>)}</ul></div>
          : <iframe title="Báo phí" srcDoc={doc} sandbox="allow-scripts" className={'w-full rounded border border-[#E6D9A8] bg-[#d9d9d9] ' + (lon ? 'h-[85vh]' : 'h-[520px]')} />}
        <div className="flex items-center gap-3 mt-3">
          <button type="button" onClick={taiVe} disabled={!st.html} className="s-btn-p px-4 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-50" style={{ background: 'linear-gradient(180deg,#E8761E,#B3261E)' }}>⬇ Tải file báo phí (Word)</button>
          {tai && <span className="text-xs text-gray-600">{tai}</span>}
        </div>
        <p className="text-xs text-gray-500 mt-2">Đây là bản sẽ gửi khách, dựng từ biểu mẫu của công ty (tài khoản ACB). Bấm nút trên để tải file.{st.busy && st.html ? ' Đang cập nhật…' : ''}</p>
      </div>
    </div>
  )
}
