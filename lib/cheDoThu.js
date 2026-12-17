// CHẾ ĐỘ THỬ (chỉ có ở bản tách D:\SOATXET-APP, KHÔNG có trong app gốc): chạy thử Soát xét trên máy,
// không cần Supabase / đăng nhập. Bật bằng NEXT_PUBLIC_CHE_DO_THU=1 trong .env.local; xoá dòng đó là về đăng nhập thật.
export const CHE_DO_THU = process.env.NEXT_PUBLIC_CHE_DO_THU === '1'

export const NGUOI_THU = {
  staffId: 'thu-admin', role: 'admin', roomId: 'thu-p1', roles: ['admin'], roomIds: ['thu-p1'], extraRoles: [],
}

export const PHONG_THU = [{ id: 'thu-p1', name: 'Phòng Kế toán 1', type: 'accounting' }]

export const ME_THU = {
  hoSo: { id: 'thu-admin', full_name: 'Người dùng thử', email: 'thu@localhost', phone: '', role: 'admin', room_id: 'thu-p1', rooms: { name: 'Phòng Kế toán 1' } },
  hcnsOnly: false, noAccounting: false, laRemote: false,
  staffId: 'thu-admin', role: 'admin', roomId: 'thu-p1', roles: ['admin'], roomIds: ['thu-p1'],
  leaderRoomIds: ['thu-p1'], roomRoles: { 'thu-p1': ['admin'] },
}

const mk = (id, ten, maKH, mst, kyKhai, laHkd = false) => ({
  id, ten, maKH, mst, kyKhai, laHkd, batDau: '2025-01-01', ngungTu: null, roomId: 'thu-p1', phong: 'Phòng Kế toán 1',
  nhanVien: 'Người dùng thử', nhanVienPhu: [], vaiTro: 'quan_tri',
})
export const CONG_TY_THU = [
  mk('thu-1', 'Công ty Mẫu (dữ liệu thử)', 'KH001', '0109999982', 'thang'),
  mk('thu-2', 'Công ty CP Hoàng Gia', 'KH002', '0309876543', 'thang'),
  mk('thu-3', 'Công ty TNHH Sao Việt', 'KH003', '0314455667', 'quy'),
  mk('thu-4', 'HKD Nguyễn Văn An', 'KH004', '8123456789', 'quy', true),
]
