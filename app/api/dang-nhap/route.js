import { kiemTra, taoCookie, docCookie, TEN_COOKIE, nguoiDangNhapThu } from '@/lib/taiKhoanThu'

const goi = tk => ({ id: tk.id, name: tk.name, role: tk.role, user: tk.user })
export async function GET() {
  const tk = await nguoiDangNhapThu()
  return tk ? Response.json({ me: goi(tk) }) : Response.json({ error: 'Chưa đăng nhập' }, { status: 401 })
}
export async function POST(request) {
  const b = await request.json().catch(() => ({}))
  const tk = kiemTra(b.user, b.pass)
  if (!tk) return Response.json({ error: 'Sai tên đăng nhập hoặc mật khẩu' }, { status: 401 })
  const res = Response.json({ me: goi(tk) })
  res.headers.append('Set-Cookie', `${TEN_COOKIE}=${taoCookie(tk.id)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 12}`)
  return res
}
export async function DELETE() {
  const res = Response.json({ ok: true })
  res.headers.append('Set-Cookie', `${TEN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`)
  return res
}
