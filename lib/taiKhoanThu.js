// Tài khoản của web TEST (chỉ lưu mã băm scrypt, không lưu mật khẩu). Mật khẩu ghi ở TAI-KHOAN-THU.txt (không đưa lên git).
import { scryptSync, timingSafeEqual, createHmac, randomBytes } from 'node:crypto'

export const TAI_KHOAN = [
  {
    "user": "quantri",
    "id": "thu-admin",
    "name": "Quản trị",
    "role": "admin",
    "salt": "87158c7bdf97534b",
    "hash": "96c236c701208a1378567890f41131e077781efa01b8ff0f2b063d3107c24ba4"
  },
  {
    "user": "chuyenvien1",
    "id": "thu-kd1",
    "name": "Chuyên viên 1",
    "role": "sales",
    "salt": "1239a032e07d9cd2",
    "hash": "20188e7403cdf385aed4bc19e0f822a3bb63b65c36fb6f973fa66ee9aa220382"
  },
  {
    "user": "chuyenvien2",
    "id": "thu-kd3",
    "name": "Chuyên viên 2",
    "role": "sales",
    "salt": "aaa42986d75d197c",
    "hash": "cf661144f53d3597a3a1af5577ebb955e54f7f8eeb7009c4f1d97d9879357c0f"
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
