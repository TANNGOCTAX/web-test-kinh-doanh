'use client'
import { useState } from 'react'

export default function DangNhap() {
  const [user, setUser] = useState(''), [pass, setPass] = useState(''), [loi, setLoi] = useState(''), [busy, setBusy] = useState(false)
  const vao = async e => {
    e.preventDefault(); setBusy(true); setLoi('')
    const r = await fetch('/api/dang-nhap', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user, pass }) })
    if (r.ok) { location.href = '/sales'; return }
    setLoi((await r.json().catch(() => ({}))).error || 'Không đăng nhập được'); setBusy(false)
  }
  const cls = 'w-full rounded-lg border border-[#E6D9A8] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#B3261E]'
  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: 'linear-gradient(180deg,#FFF6CC,#FFFDF5)' }}>
      <form onSubmit={vao} className="w-full max-w-sm rounded-2xl bg-white shadow-lg overflow-hidden border border-[#E6D9A8]">
        <div className="px-5 py-4 text-white font-bold" style={{ background: 'linear-gradient(90deg,#9E1F18,#B3261E)' }}>Phòng Kinh doanh — đăng nhập (bản thử)</div>
        <div className="p-5 space-y-3">
          <label className="block text-sm font-medium">Tên đăng nhập<input className={cls + ' mt-1'} value={user} onChange={e => setUser(e.target.value)} autoFocus autoComplete="username" /></label>
          <label className="block text-sm font-medium">Mật khẩu<input type="password" className={cls + ' mt-1'} value={pass} onChange={e => setPass(e.target.value)} autoComplete="current-password" /></label>
          {loi && <p className="text-sm text-[#B3261E]">{loi}</p>}
          <button disabled={busy || !user || !pass} className="w-full py-2.5 rounded-lg text-white font-semibold disabled:opacity-50" style={{ background: 'linear-gradient(180deg,#E8761E,#B3261E)' }}>{busy ? 'Đang vào…' : 'Đăng nhập'}</button>
        </div>
      </form>
    </div>
  )
}
