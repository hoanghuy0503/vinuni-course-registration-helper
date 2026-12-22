# VinUni Course Registration Helper

Extension Chrome hỗ trợ đăng ký tín chỉ trên cổng sinh viên VinUni. Extension đếm ngược tới giờ mở cổng, tìm lớp theo thứ tự ưu tiên của bạn và khoanh đỏ nút cần bấm.

**Bạn tự bấm "Đăng ký" và "Xác nhận".** Extension không bấm hai nút này, không đăng nhập thay bạn và không xử lý CAPTCHA.

> **Trạng thái: bản thử nghiệm.** Extension mới được kiểm tra trên trang giả lập dựng theo handbook của trường, chưa kiểm tra trên trang thật. Hãy bấm **Chạy thử** trước ngày đăng ký, và luôn sẵn sàng đăng ký bằng tay.
>
> Đây là dự án cá nhân, không phải sản phẩm của VinUniversity. Hãy tự kiểm tra quy định đăng ký tín chỉ của trường trước khi dùng.

## Tính năng

- Đếm ngược theo giờ server, không phụ thuộc đồng hồ máy bạn chạy nhanh hay chậm.
- Báo âm thanh trước giờ mở 2 phút và khi mở cổng.
- Tự tìm môn, đọc trạng thái lớp, chuyển sang lớp dự phòng khi lớp hết chỗ hoặc trùng lịch.
- Cảnh báo nếu popup xác nhận hiện sai mã lớp.
- Tạm dừng khi gặp CAPTCHA để bạn tự giải.
- Bảng tổng kết và nhật ký tải về được.
- Dùng được với giao diện tiếng Việt và tiếng Anh của trang.

## Cài đặt

1. Tải code: bấm **Code → Download ZIP** ở đầu trang này rồi giải nén. Hoặc dùng git:
   ```bash
   git clone https://github.com/hoanghuy0503/vinuni-course-registration-helper.git
   ```
2. Mở `chrome://extensions` trong Chrome.
3. Bật **Developer mode** ở góc trên bên phải.
4. Bấm **Load unpacked** và chọn thư mục `extension` bên trong thư mục vừa tải.
5. Đăng nhập cổng sinh viên và mở trang [Đăng ký tín chỉ](https://one.vinuni.edu.vn/student-all-new/hoc-tap/dang-ky-tin-chi). Bảng điều khiển hiện ở góc dưới bên trái.

Đừng xóa hoặc di chuyển thư mục đã tải, vì Chrome chạy extension trực tiếp từ đó.

**Cập nhật bản mới:** tải lại code, bấm nút tải lại của extension trong `chrome://extensions`, rồi tải lại trang đăng ký.

## Sử dụng

### Trước ngày đăng ký

1. Điền vào bảng điều khiển:
   - **Giờ mở cổng**, theo giờ Việt Nam.
   - **Học kỳ**, đúng như chữ trên trang, ví dụ `Spring 2027`.
   - **Danh sách môn**, mỗi dòng một môn, môn ưu tiên đứng trước. Sau dấu hai chấm là mã lớp, lớp chính trước, lớp dự phòng sau:
     ```
     ARTS1030: AAASU261, AAASU262
     CECS1040: IALSU261
     ```
     Dùng đúng mã ở cột **Mã lớp** (Section Code) trên trang.
2. Bấm **Thử âm thanh** để chắc chắn bạn nghe được.
3. Bấm **Chạy thử**. Extension tìm từng môn và cho biết sẽ chọn lớp nào, không đăng ký gì cả.

### Ngày đăng ký

1. Đăng nhập, mở trang Đăng ký tín chỉ và bấm **Bắt đầu chờ giờ mở**.
2. Giữ tab này hiển thị trên màn hình và đừng để máy ngủ.
3. Khi có tiếng báo trước 2 phút, bấm **Tải lại trang** để kiểm tra bạn vẫn còn đăng nhập. Nếu nút **Bấm để bật âm thanh** hiện ra thì bấm nó.
4. Tới giờ mở, trang tự tải lại một lần. Bạn có thể tắt việc này trong bảng điều khiển.
5. Bấm nút **Đăng ký** được khoanh đỏ, rồi bấm **Xác nhận** trong popup. Muốn chuyển sang lớp dự phòng thì bấm **Bỏ qua lớp này**.
6. Khi xong, kéo xuống cuối trang và tự kiểm tra danh sách lớp đã đăng ký.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không thấy bảng điều khiển | Kiểm tra bạn đang ở đúng trang Đăng ký tín chỉ và extension đang bật, rồi tải lại trang. |
| Không có âm thanh | Bấm một lần vào trang. Chrome chỉ cho phát âm thanh sau khi bạn đã bấm vào trang. |
| "Hãy chọn học kỳ..." | Chọn học kỳ trên trang, hoặc sửa ô Học kỳ cho khớp chữ trên trang. |
| "Không tìm thấy lớp" | Kiểm tra mã lớp, và chọn bộ lọc "Tất cả học phần" trên trang. |
| Extension báo lỗi | Đăng ký bằng tay ngay, rồi tải `log.txt` để xem lại sau. |

## Quyền riêng tư

- Extension chỉ chạy trên `one.vinuni.edu.vn` và chỉ xin quyền `storage`.
- Cài đặt, kết quả và nhật ký lưu trong Chrome trên máy bạn, không gửi đi đâu.
- Extension không đọc và không lưu mật khẩu.
- `log.txt` có mã môn và kết quả đăng ký của bạn. Hãy xem lại trước khi gửi cho người khác.
