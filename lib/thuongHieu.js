// Bản WEB TEST Phòng Kinh doanh: KHÔNG có logo, tên công ty hay tên riêng nào. Giá trị dưới đây chỉ là chữ giữ chỗ
// để báo giá / hợp đồng Word xuất ra được khi thử — đổi tại đây khi dùng thật.
export const THUONG_HIEU = {
  ten: 'Công ty', tenMenu: 'WEB TEST', moTa: 'Phòng Kinh doanh — bản thử nghiệm', slogan: '',
  logo: '', logoVuong: '', logoNgang: '', anhChiaSe: '', kenhGuiChungTu: '',
  tenMien: 'localhost', emailMien: '', emailQuanTri: '', emailNhanBackup: '',
  maKho: 'kinhdoanhtest', maHopDong: 'TEST', tienToBieuMau: '',
  batHopDong: true, luuDriveKinhDoanh: false,
  banQuyen: { chuSoHuu: '', tenNgan: '', duocCap: '', mstDuocCap: '' },
  duoiChuyenKhoan: 'TEST',
  phapLy: {
    tenDayDu: 'CÔNG TY (TÊN THỬ NGHIỆM)', tenNgan: 'Công ty', linhVuc: '', diaChi: '', maSoThue: '',
    nganHang: '', chiNhanh: '', maNganHangQR: '', soTaiKhoan: '', chuTaiKhoan: '',
    nguoiDaiDien: '', chucVu: '', danhXung: '', dienThoai: '', website: '', hotline: '', email: '',
  },
  baoGia: { tenGoi: '', hotline: '', dtChanTrang: '', gioiThieu: [] },
}

export const maBieuMau = (ma) => (THUONG_HIEU.tienToBieuMau ? THUONG_HIEU.tienToBieuMau + '.' : '') + ma
