ENGLISH MOCK EXAM - THI THỬ TIẾNG ANH LỚP 9

1. Chạy thử trên máy
- Mở index.html bằng Chrome hoặc Edge.
- Nếu trình duyệt không phát MP3 khi mở trực tiếp, mở Terminal tại thư mục này và chạy:
  python -m http.server 8000
- Truy cập http://localhost:8000

2. Deploy miễn phí bằng GitHub Pages
- Tạo repository GitHub mới và chọn Public.
- Tải lên NỘI DUNG bên trong thư mục english-mock-exam vào thư mục gốc của repository.
  index.html phải nằm cùng cấp với thư mục assets, hai file MP3, các file PDF/DOCX và README.txt.
- Tải lên bằng nút Add file > Upload files trên GitHub, hoặc chạy các lệnh sau trong thư mục website:
  git init
  git add .
  git commit -m "Add English mock exam website"
  git branch -M main
  git remote add origin https://github.com/<ten-tai-khoan>/<ten-repository>.git
  git push -u origin main
- Trên GitHub, mở Settings > Pages.
- Trong Build and deployment, chọn Deploy from a branch.
- Chọn branch main và folder /(root), sau đó nhấn Save.
- Chờ GitHub hoàn tất deploy. Link website sẽ có dạng:
  https://<ten-tai-khoan>.github.io/<ten-repository>/
- Nếu repository có tên <ten-tai-khoan>.github.io, link thường là:
  https://<ten-tai-khoan>.github.io/
- Mỗi lần cập nhật source, push commit mới; GitHub Pages sẽ deploy lại.

3. Quản lý đề thi
- Mở tab Quản trị và nhập mật khẩu mặc định admin123.
- Tạo đề, chọn nhóm Listening/Reading/Writing, thêm phần thi và câu hỏi.
- Có thể thêm đáp án, điểm, lựa chọn trắc nghiệm, nội dung bài đọc, hình ảnh và file nghe MP3.
- Nút Xem trước để kiểm tra đề trước khi lưu.
- Đề gốc được giữ nguyên; muốn chỉnh sửa đề gốc, chọn Sao chép để chỉnh sửa.

4. Làm bài và xem kết quả
- Chọn đề, tìm theo tên/chủ đề hoặc lọc theo chủ đề và mức độ, sau đó nhấn Bắt đầu thi.
- Dùng danh sách số câu để di chuyển; câu đã làm được tô màu.
- Hết giờ, hệ thống tự động nộp. Nếu còn câu trống, hệ thống sẽ hỏi xác nhận trước khi nộp.
- Câu có đáp án xác định được chấm tự động. Câu viết tự do và câu thiếu đáp án được hiện đáp án tham khảo nếu có, không bị tính là sai.
- Lịch sử, điểm và câu trả lời được lưu trong LocalStorage. File MP3/hình ảnh tải lên được lưu bằng IndexedDB để tránh giới hạn dung lượng LocalStorage.

5. Nội dung, kiểm tra và giới hạn
- Thư viện hiện có đề HSG Tiếng Anh 9 TP.HCM 2025-2026 và đề HSG lớp 9 tỉnh Ninh Bình 2021-2022.
- Đề Ninh Bình được đối chiếu với PDF đề thi và đáp án; ba bài nghe Part 1/2/3 được gắn với đúng phần thi.
- Đề Ninh Bình có 13 điểm được chấm tự động; 5 điểm viết tự luận được hiển thị để học sinh tự đối chiếu.
- Đáp án Listening Part 1 của đề TP.HCM đã được sửa theo answer key gốc; không thay đổi file nghe của hai đề.
- Guided Cloze chỉ hiển thị lựa chọn có trong tài liệu. Các lựa chọn không có trong bản gốc được ghi chú, không tự tạo.
- Phần Sentence Transformation là bài viết tự do: website hiển thị đáp án tham khảo để học sinh tự đối chiếu, không chấm máy.
- Không cần đăng ký/đăng nhập học sinh. Đây là website tĩnh; đề do quản trị viên tạo bằng giao diện và kết quả chỉ nằm trên trình duyệt hiện tại, không tự động đồng bộ sang máy khác.
- Để hiển thị đề mới cho tất cả người truy cập, cập nhật assets/exam-data.js trong source và push lại lên GitHub.
- Mật khẩu admin123 chỉ là lớp chặn giao diện phía trình duyệt, không phải bảo mật thực sự. Không đưa thông tin bí mật vào mã nguồn công khai.

CẤU TRÚC THƯ MỤC
index.html                 Trang web gốc của GitHub Pages
assets/style.css           Giao diện responsive
assets/app.js              Làm bài, chấm điểm, quản trị và lưu trữ
assets/exam-data.js        Dữ liệu đề thi HSG TP.HCM
assets/ninh-binh-2021-22.js Dữ liệu đề thi HSG Ninh Bình
Part 1.mp3, Part 2.mp3     Audio gốc
De_NinhBinh/                PDF đề/đáp án và ba file MP3 Ninh Bình
de-thi-chinh-thuc.*        Đề thi gốc PDF/DOCX
dap-an.*                   Đáp án gốc PDF/DOCX
