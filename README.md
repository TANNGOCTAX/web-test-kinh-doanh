# Web test Phòng Kinh doanh (màu Tấn Ngọc, không thương hiệu) — báo phí theo bộ báo phí của công ty

    npm install
    pip install python-docx
    npm run dev                  # http://localhost:3500

- Giao diện + chức năng như web test gốc: Khách tiềm năng, Báo giá / Báo phí, Báo cáo kinh doanh (doanh số, thưởng, hợp đồng, thu tiền).
- Bước 3 của báo giá: chọn 1 trong 7 khuôn báo phí của công ty (Khuôn 1, 2, 3 kế toán, 2-LK, Sổ sách, Tạm ngưng, Thành lập) + câu hỏi thu thập riêng từng khuôn.
- Tính phí + dựng Word bằng bộ báo phí GỐC (baogia-tnt/app/*.py, baogia-tnt/word/, baogia-tnt/data/pricing.json) qua baogia-tnt/bridge.py. Không sửa các file này; đổi giá thì sửa data/pricing.json (và lib/baogiaBangGia.json cho Khuôn 3 tính ngay trên trình duyệt).
- Dữ liệu giả lưu ở .thu-db.json (xóa để về dữ liệu mẫu).
