// Tài khoản của web TEST (chỉ lưu mã băm scrypt, không lưu mật khẩu). Mật khẩu ghi ở TAI-KHOAN-THU.txt (không đưa lên git).
import { scryptSync, timingSafeEqual, createHmac, randomBytes } from 'node:crypto'

export const TAI_KHOAN = [
  {
    "user": "quantri",
    "id": "thu-admin",
    "name": "Quản trị",
    "role": "admin",
    "salt": "3c7742de623cffd6",
    "hash": "10f7f293dd8c1cb297b50e2e80f19bf2091f39189378c037803a8c035693224b"
  },
  {
    "user": "chuyenvien1",
    "id": "thu-kd1",
    "name": "Chuyên viên 1",
    "role": "sales",
    "salt": "6190594dc6154e67",
    "hash": "bf504b624d9a5cbd1d5f2cacf0002a80e88287c06839c80e9f766930ecd1dd6d"
  },
  {
    "user": "chuyenvien2",
    "id": "thu-kd3",
    "name": "Chuyên viên 2",
    "role": "sales",
    "salt": "3cf9bda34f70d4b7",
    "hash": "a728936ef723b65f5b02a6469291c89830a356c6dad4bc1a06763fc4c0e5a401"
  }
]
// Khóa ký cookie lấy từ biến môi trường THU_BI_MAT (.env.local, KHÔNG đưa lên git); thiếu thì dùng khóa ngẫu nhiên theo lần chạy
const BI_MAT = process.env.THU_BI_MAT || randomBytes(32).toString('hex')
export const TEN_COOKIE = 'thu_phien'

export function kiemTra(user, pass) {
  const tk = TAI_KHOAN.find(t => t.user === String(user || '').trim().toLowerCase())
  if (!tk) return null
  const h = scryptSync(String(pass || ''), tk.salt, 32)
  return timingSafeEqual(h, Buffer.from(tk.hash, 'hex')) ? tk : null
}
const ky = id => createHmac('sha256', BI_MAT).update(id).digest('hex').slice(0, 32)
export const taoCookie = id => id + '.' + ky(id)
export function docCookie(v) {
  const [id, k] = String(v || '').split('.')
  const tk = TAI_KHOAN.find(t => t.id === id)
  return tk && k === ky(id) ? tk : null
}
export async function nguoiDangNhapThu() {
  const { cookies } = await import('next/headers')
  return docCookie((await cookies()).get(TEN_COOKIE)?.value)
}
