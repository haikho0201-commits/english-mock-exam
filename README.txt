ENGLISH MOCK EXAM – HƯỚNG DẪN SỬ DỤNG

1. Giải nén file ZIP.
2. Mở index.html bằng Chrome/Edge để dùng trực tiếp. Nếu trình duyệt chặn phát MP3 khi mở file, chạy máy chủ cục bộ:
   - Mở Terminal/CMD tại thư mục đã giải nén
   - Chạy: python -m http.server 8000
   - Mở http://localhost:8000
3. Đề gốc HSG Tiếng Anh 9 TP.HCM 2025–2026 đã được nạp sẵn. Hai tệp Part 1.mp3 và Part 2.mp3 là âm thanh gốc từ ZIP người dùng gửi.
4. Tạo đề mới: vào Quản lý đề thi → đăng nhập quản trị bằng mật khẩu demo admin123 → nhập thông tin đề → thêm phần thi → thêm câu hỏi/đáp án → Lưu đề thi.
5. Kết quả được lưu trong LocalStorage của trình duyệt. Có thể xuất từng kết quả thành CSV.
6. Chấm điểm: đáp án trắc nghiệm/điền từ được so khớp tự động. Câu nhiều chỗ trống nhập các đáp án theo thứ tự, ngăn cách bằng dấu |. Các câu viết lại câu được so sánh với đáp án mẫu; câu đúng nhưng diễn đạt khác có thể bị đánh dấu sai và cần giáo viên kiểm tra.

LƯU Ý KỸ THUẬT
- Đây là bản chạy cục bộ (HTML/CSS/JavaScript), không cần cài database hay PHP.
- Đề thi và kết quả lưu trên chính trình duyệt/máy tính; xóa dữ liệu trình duyệt có thể làm mất dữ liệu.
- Mật khẩu admin123 chỉ phục vụ demo, không phải bảo mật thực tế.
- Các câu hỏi trắc nghiệm trong tài liệu nguồn không có toàn bộ phương án A/B/C/D được trích vào giao diện; phần này nhập chữ cái đáp án theo answer key. Bạn có thể bổ sung phương án qua công cụ tạo đề.
