'use client'
// Menu trái web test Phòng Kinh doanh — không logo, không tên riêng.
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { THUONG_HIEU } from '@/lib/thuongHieu'

const MUC = [
  { href: '/sales', icon: '🎯', label: 'Khách tiềm năng', chinhXac: true },
  { href: '/sales/quotes', icon: '🧾', label: 'Báo giá / Báo phí' },
  { href: '/sales/report', icon: '📈', label: 'Báo cáo kinh doanh' },
]

export default function Sidebar({ onClose }) {
  const pathname = usePathname()
  return (
    <div className="h-full flex flex-col border-r border-[#E3C75A]" style={{ background: 'linear-gradient(180deg,#F9E57A 0%,#F2D55C 55%,#EBC84F 100%)' }}>
      <nav className="p-3 pt-4 space-y-1">
        {MUC.map(m => {
          const dang = m.chinhXac ? pathname === m.href : pathname.startsWith(m.href)
          return (
            <Link key={m.href} href={m.href} onClick={onClose}
              className={'flex items-center gap-2 px-3 py-2 rounded-lg text-sm ' + (dang ? 'bg-white text-[#B3261E] font-semibold border-l-4 border-[#B3261E] shadow-sm' : 'text-[#9E1F18] hover:bg-white/50')}>
              <span>{m.icon}</span>{m.label}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
