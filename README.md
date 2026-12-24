# VinUni Course Registration Helper

Extension Chrome hỗ trợ đăng ký tín chỉ trên cổng sinh viên VinUni. Extension đếm ngược tới giờ mở cổng, tìm lớp theo thứ tự ưu tiên của bạn rồi đăng ký.

Có hai chế độ:

- **Tự bấm bằng tay (mặc định):** extension khoanh đỏ nút, bạn bấm nút đăng ký và nút xác nhận trong popup.
- **Tự động đăng ký:** tick ô "Tự động đăng ký", extension bấm cả hai nút thay bạn.

Extension không đăng nhập thay bạn, không xử lý CAPTCHA và không bao giờ hủy môn đã đăng ký.

> **Trạng thái: bản thử nghiệm.** Bản 0.4.0 được chỉnh theo cấu trúc trang thật (tháng 12/2026): bảng lớp, tìm kiếm, chọn học kỳ và popup xác nhận. Chế độ tự động đã đăng ký thành công một lớp trên trang thật khi cổng đang mở. Extension chưa được thử đúng thời điểm mở cổng, lúc nhiều người đăng ký cùng lúc. Hãy bấm **Chạy thử** trước ngày đăng ký, và luôn sẵn sàng đăng ký bằng tay.
>
> Đây là dự án cá nhân, không phải sản phẩm của VinUniversity. Hãy tự kiểm tra quy định đăng ký tín chỉ của trường trước khi dùng.

## Tính năng

- Đếm ngược theo giờ server, không phụ thuộc đồng hồ máy bạn chạy nhanh hay chậm.
- Báo âm thanh trước giờ mở 2 phút và khi mở cổng.
- Tìm thẳng theo mã lớp (Section Code), đọc trạng thái lớp, chuyển sang lớp dự phòng khi lớp hết chỗ hoặc trùng lịch.
- Tự chọn học kỳ, và tìm sẵn lớp đầu tiên trước giờ mở 20 giây.
- Làm mới danh sách bằng nút Reload Data của trang, không tải lại trang.
- Không tự vào danh sách chờ (Waitlist) và không chọn Audit Registration.
- Chỉ xác nhận khi popup hiện đúng mã lớp. Sai mã thì cảnh báo và chờ bạn xử lý.
- Khi trang quá tải thì thử lại, cách nhau ít nhất 1,5 giây, có giới hạn số lần.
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
5. Đăng nhập cổng sinh viên và mở trang [Đăng ký tín chỉ](https://one.vinuni.edu.vn/student/hoc-tap/dang-ky-tin-chi). Bảng điều khiển hiện ở góc dưới bên trái.

Đừng xóa hoặc di chuyển thư mục đã tải, vì Chrome chạy extension trực tiếp từ đó.

**Cập nhật bản mới:** tải lại code, bấm nút tải lại của extension trong `chrome://extensions`, rồi tải lại trang đăng ký.

## Sử dụng

### Trước ngày đăng ký

1. Điền vào bảng điều khiển:
   - **Giờ mở cổng**, theo giờ Việt Nam.
   - **Học kỳ**, đúng như chữ trên trang, ví dụ `Spring 2027`.
   - **Mã lớp**, đúng như cột **Mã lớp** (Section Code) trên trang, mỗi dòng một lớp, ưu tiên đứng trước:
     ```
     CECS1031-SPR27-01
     MATH1020-SPR27-02, MATH1020-SPR27-03
     ```
     Muốn có lớp dự phòng thì ghi cùng dòng, cách nhau dấu phẩy. Extension thử lần lượt và chỉ lấy một lớp cho mỗi dòng.
   - **Tự động đăng ký** và **Số lần thử tối đa mỗi lớp**, nếu bạn muốn extension tự bấm.
2. Bấm **Thử âm thanh** để chắc chắn bạn nghe được.
3. Bấm **Chạy thử**. Extension tìm từng lớp và cho biết sẽ chọn lớp nào, không đăng ký gì cả.

### Ngày đăng ký

1. Đăng nhập, mở trang Đăng ký tín chỉ và bấm **Bắt đầu chờ giờ mở**.
2. Giữ tab này hiển thị trên màn hình và đừng để máy ngủ.
3. Khi có tiếng báo trước 2 phút, bấm **Tải lại trang** để kiểm tra bạn vẫn còn đăng nhập. Nếu nút **Bấm để bật âm thanh** hiện ra thì bấm nó.
4. Tới giờ mở, trang tự mở khóa nút đăng ký. **Đừng bấm F5**: trang của trường khuyến cáo không tải lại, và tải lại sẽ đưa trang về học kỳ hiện tại.
5. Ở chế độ tự động, bạn chỉ cần theo dõi và xử lý CAPTCHA nếu có. Ở chế độ bằng tay, bấm nút **Đăng ký** được khoanh đỏ, rồi bấm **Register** trong popup. Muốn chuyển sang lớp dự phòng thì bấm **Bỏ qua lớp này**.
6. Khi xong, kéo xuống cuối trang và tự kiểm tra danh sách lớp đã đăng ký.

## Xử lý sự cố

| Hiện tượng | Cách xử lý |
| --- | --- |
| Không thấy bảng điều khiển | Kiểm tra bạn đang ở đúng trang Đăng ký tín chỉ và extension đang bật, rồi tải lại trang. |
| Không có âm thanh | Bấm một lần vào trang. Chrome chỉ cho phát âm thanh sau khi bạn đã bấm vào trang. |
| "Hãy chọn học kỳ..." | Extension không tự chọn được. Chọn học kỳ trên trang, hoặc sửa ô Học kỳ cho khớp chữ trên trang. |
| "Nút đăng ký bị khóa" | Xem lý do trong ngoặc, ví dụ vượt số tín chỉ tối đa. Trước giờ mở cổng thì nút bị khóa là bình thường. |
| "Không tìm thấy lớp" | Kiểm tra mã lớp, và chọn bộ lọc "Tất cả học phần" trên trang. |
| Extension báo lỗi | Đăng ký bằng tay ngay, rồi tải `log.txt` để xem lại sau. |

## Quyền riêng tư

- Extension chỉ chạy trên `one.vinuni.edu.vn` và chỉ xin quyền `storage`.
- Cài đặt, kết quả và nhật ký lưu trong Chrome trên máy bạn, không gửi đi đâu.
- Extension không đọc và không lưu mật khẩu.
- `log.txt` có mã môn và kết quả đăng ký của bạn. Hãy xem lại trước khi gửi cho người khác.
