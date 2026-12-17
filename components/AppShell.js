'use client'
import { useEffect, useState } from 'react'
import { THUONG_HIEU } from '@/lib/thuongHieu'
import Sidebar from './Sidebar'

// Khung trang: thanh trên vàng + viền đỏ (màu đặc trưng), không logo, không tên riêng.
export default function AppShell({ children }) {
  const [mo, setMo] = useState(false)
  const [me, setMe] = useState(null)
  useEffect(() => { fetch('/api/dang-nhap').then(r => (r.ok ? r.json() : null)).then(j => { if (j?.me) setMe(j.me); else location.href = '/login' }).catch(() => {}) }, [])
  const thoat = async () => { await fetch('/api/dang-nhap', { method: 'DELETE' }); location.href = '/login' }
  return (
    <div className="min-h-screen flex flex-col bg-[#FFFDF5]">
      <header className="sticky top-0 z-40 flex items-center gap-3 px-4 py-2.5 border-b-[3px] border-[#B3261E]" style={{ background: 'linear-gradient(90deg,#D0A63A 0%,#F7E36B 55%,#D0A63A 100%)' }}>
        <button onClick={() => setMo(true)} className="md:hidden p-1 text-[#9E1F18]" aria-label="Mở menu">☰</button>
        <span className="font-bold text-[#9E1F18] tracking-wide" style={{ fontFamily: '"Times New Roman", serif' }}>{THUONG_HIEU.tenMenu}</span>
        <span className="text-xs text-[#8E1D17]">{THUONG_HIEU.moTa}</span>
        {me && (
          <span className="ml-auto flex items-center gap-2 text-sm text-[#9E1F18]">
            <b>{me.name}</b><span className="text-xs hidden sm:inline">({me.role === 'admin' ? 'xem tất cả' : 'chỉ dữ liệu của mình'})</span>
            <button onClick={thoat} className="px-2.5 py-1 rounded-lg bg-white/70 border border-[#B3261E] text-xs font-semibold hover:bg-white">Đăng xuất</button>
          </span>
        )}
      </header>
      <div className="flex flex-1 min-h-0">
        <aside className="hidden md:flex flex-col w-60 flex-shrink-0 sticky top-[52px] h-[calc(100vh-52px)]"><Sidebar /></aside>
        {mo && (
          <div className="fixed inset-0 z-50 md:hidden">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMo(false)} />
            <aside className="absolute left-0 top-0 bottom-0 w-64 max-w-[80vw] shadow-xl"><Sidebar onClose={() => setMo(false)} /></aside>
          </div>
        )}
        <main className="flex-1 min-w-0">{children}</main>
      </div>
    </div>
  )
}
