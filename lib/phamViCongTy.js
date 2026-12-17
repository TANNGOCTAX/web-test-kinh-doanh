// Ai được XEM dữ liệu của một công ty (thẻ công ty, danh sách khách hàng, tệp đính kèm, lịch sử thu/phí,
// Dịch vụ khác, hợp đồng, ĐNTT, checklist…). Báo cáo kiểm thử bảo mật 09/12/2026 của bản gốc: các route này
// chỉ đòi đăng nhập → tài khoản nhân viên chưa được giao công ty nào vẫn đọc được MỌI công ty (màn hình lọc
// bớt ở trình duyệt, máy chủ thì trả hết).
//
// Quy tắc:
//   - Quản trị / vai trò hệ thống                     → mọi công ty
//   - Vai trò CHÍNH có quyền view_all_rooms / manage_clients (Nhân viên NB, Trưởng phòng theo bảng quyền hiện tại)
//                                                     → mọi công ty (cùng luật lib/debtScope.js)
//   - Nhân viên chính / phụ                           → công ty mình phụ trách
//   - Trưởng phòng / quản lý                          → công ty của phòng mình LÀM TRƯỞNG (kiêm nhiệm: đúng phòng kiêm nhiệm)
//                                                       + phòng đặc thù (lib/specialRooms.js), như requireRoomAccess
//   ⚠ Đồng nghiệp CÙNG PHÒNG KHÔNG xem công ty của nhau (bản gốc chốt 09/12/2026, báo cáo kiểm thử lần 2) — muốn làm thay
//     thì gán làm nhân viên phụ. Trang Phòng (/api/admin/room) với nhân viên thường chỉ trả công ty của chính người đó.
//   - Nhóm HCNS (quyền view_hcns)                     → công ty có dùng / từng dùng dịch vụ HCNS (mở thẻ từ Phòng HCNS)
// Phòng của công ty SUY TỪ NHÂN VIÊN PHỤ TRÁCH (lib/clientRoom.js), không đọc clients.room_id.
//
// Mật khẩu khách hàng dùng luật CHẶT hơn — lib/credentialScope.js. Ghi công nợ — lib/debtScope.js.
import { mapPhongTuDanhSachNV, phongCuaMotCongTy } from './clientRoom.js'
import { roomsWithRole } from './roleUnion.js'
import { isSharedRoom } from './specialRooms.js'
import { coVaiTroHeThong, vaiTroCoQuyen } from './quyenCache.js'

const QUYEN_XEM_TAT_CA = ['view_all_rooms', 'manage_clients']
const vaiTro = c => (c?.roles?.length ? c.roles : [c?.role]).filter(Boolean)

// Phần không phụ thuộc công ty: tính một lần cho mỗi lượt gọi.
async function nenTang(supabase, caller) {
  const roles = vaiTro(caller)
  if (!caller?.staffId) return { khong: true }
  if (roles.includes('admin') || await coVaiTroHeThong(supabase, roles)) return { tatCa: true }
  if (await vaiTroCoQuyen(supabase, [caller.role].filter(Boolean), QUYEN_XEM_TAT_CA)) return { tatCa: true }
  return {
    phongTruong: new Set(roomsWithRole(caller, ['leader', 'manager'])),
    laTruongPhong: roomsWithRole(caller, ['leader', 'manager']).length > 0,
    xemHcns: await vaiTroCoQuyen(supabase, roles, ['view_hcns']),
  }
}

const hopLe = (nt, { client, phong, laPhu, coHcns }) =>
  !!client && (
    client.assigned_to === nt.staffId || laPhu ||
    (phong && nt.phongTruong.has(phong)) ||
    (phong && nt.laTruongPhong && isSharedRoom(phong)) ||
    (nt.xemHcns && coHcns)
  )

// Kiểm MỘT công ty. Trả true / false.
export async function coTheXemCongTy(supabase, caller, clientId) {
  if (!clientId) return false
  const nt = await nenTang(supabase, caller)
  if (nt.khong) return false
  if (nt.tatCa) return true
  nt.staffId = caller.staffId
  const { data: client } = await supabase.from('clients')
    .select('id, assigned_to, room_id, uses_hcns').eq('id', clientId).maybeSingle()
  if (!client) return false
  if (client.assigned_to === caller.staffId) return true
  const [{ data: phu }, phong, hc] = await Promise.all([
    supabase.from('client_secondary_staff').select('staff_id').eq('client_id', clientId).eq('staff_id', caller.staffId).maybeSingle(),
    phongCuaMotCongTy(supabase, client),
    nt.xemHcns && client.uses_hcns !== true
      ? supabase.from('hcns_clients').select('id').eq('linked_client_id', clientId).limit(1)
      : Promise.resolve({ data: [] }),
  ])
  return hopLe(nt, { client, phong, laPhu: !!phu, coHcns: client.uses_hcns === true || (hc?.data || []).length > 0 })
}

// Lọc NHIỀU công ty một lượt (danh sách khách hàng). `clients` cần id, assigned_to, room_id, uses_hcns;
// `dsStaff` = [{ id, room_id }] nếu bên gọi đã tải sẵn (đỡ một vòng hỏi máy chủ).
export async function locCongTyDuocXem(supabase, caller, clients, dsStaff) {
  const nt = await nenTang(supabase, caller)
  if (nt.khong) return []
  if (nt.tatCa) return clients
  nt.staffId = caller.staffId
  const [{ data: phu }, { data: hc }] = await Promise.all([
    supabase.from('client_secondary_staff').select('client_id').eq('staff_id', caller.staffId),
    nt.xemHcns ? supabase.from('hcns_clients').select('linked_client_id').not('linked_client_id', 'is', null) : Promise.resolve({ data: [] }),
  ])
  const dsPhu = new Set((phu || []).map(r => r.client_id))
  const dsHcns = new Set((hc || []).map(r => r.linked_client_id))
  let staff = dsStaff
  if (!staff) {
    const { data } = await supabase.from('staff').select('id, room_id')
    staff = data || []
  }
  const phongCty = mapPhongTuDanhSachNV(clients, staff)
  return clients.filter(c => hopLe(nt, {
    client: c, phong: phongCty.get(c.id), laPhu: dsPhu.has(c.id), coHcns: c.uses_hcns === true || dsHcns.has(c.id),
  }))
}

// Dùng ở route: trả Response 403 khi không được xem, null khi được.
export async function chanXemCongTy(supabase, caller, clientId) {
  return (await coTheXemCongTy(supabase, caller, clientId))
    ? null
    : Response.json({ error: 'Không có quyền xem công ty này' }, { status: 403 })
}

// Hồ sơ HCNS (hcns_clients.id): nhóm HCNS (view_hcns) xem mọi hồ sơ; người khác chỉ khi hồ sơ gắn với công ty kế toán
// mà họ xem được (kế toán phụ trách xem checklist / công nợ HCNS ngay trong thẻ công ty).
export async function coTheXemHoSoHcns(supabase, caller, hcnsClientId) {
  if (!caller?.staffId || !hcnsClientId) return false
  const roles = vaiTro(caller)
  if (await vaiTroCoQuyen(supabase, roles, ['view_hcns'])) return true
  const { data } = await supabase.from('hcns_clients').select('linked_client_id').eq('id', hcnsClientId).maybeSingle()
  return !!data?.linked_client_id && coTheXemCongTy(supabase, caller, data.linked_client_id)
}

// Dùng ở route nhận ?clientId= HOẶC ?hcnsClientId=: trả Response 403 khi không được xem, null khi được.
export async function chanXemCtyHoacHcns(supabase, caller, clientId, hcnsClientId) {
  const duoc = clientId
    ? await coTheXemCongTy(supabase, caller, clientId)
    : await coTheXemHoSoHcns(supabase, caller, hcnsClientId)
  return duoc ? null : Response.json({ error: 'Không có quyền xem công ty này' }, { status: 403 })
}

// Xem TOÀN BỘ một phòng (danh sách công ty + tiền của từng nhân viên trên trang Phòng): quản trị / vai trò chính xem tất cả,
// hoặc trưởng phòng / quản lý của đúng phòng đó (TP thêm phòng đặc thù). Nhân viên thường trong phòng → false.
export async function xemToanBoPhong(supabase, caller, roomId) {
  const nt = await nenTang(supabase, caller)
  if (nt.khong) return false
  if (nt.tatCa) return true
  return nt.phongTruong.has(roomId) || (nt.laTruongPhong && isSharedRoom(roomId))
}

// Tập id công ty người gọi xem được; null = xem tất cả. Dùng khi route tự tải dữ liệu rồi cần lọc theo công ty.
export async function tapCongTyDuocXem(supabase, caller) {
  const nt = await nenTang(supabase, caller)
  if (nt.khong) return new Set()
  if (nt.tatCa) return null
  const ds = []
  for (let tu = 0; ; tu += 1000) {
    const { data, error } = await supabase.from('clients').select('id, assigned_to, room_id, uses_hcns').order('id').range(tu, tu + 999)
    if (error) throw error
    ds.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return new Set((await locCongTyDuocXem(supabase, caller, ds)).map(c => c.id))
}
