# Hướng Dẫn Sao Lưu, Khôi Phục & Xử Lý Xung Đột Dữ Liệu

DEVIC Wealth PWA được thiết kế theo nguyên tắc **không bao giờ làm mất dữ liệu đầu tư của bạn**.

## 1. Dữ liệu được lưu ở đâu?

1. **IndexedDB (`devic_wealth_db`) trên thiết bị**:
   - Store `state`: lưu toàn bộ tài sản theo tháng, danh mục cổ phiếu, nhật ký giao dịch, cổ tức, bộ lọc Core, hồ sơ/luận điểm AI và lịch sử chat.
   - Store `syncQueue`: lưu các thay đổi chưa kịp đẩy lên Google Sheets khi mất mạng.
   - Store `backups`: tự động chụp bản dự phòng tại các thời điểm quan trọng (tối đa 25 bản gần nhất, luôn giữ nguyên bản `pre_migration`).
2. **Bản dự phòng chuyển đổi từ `localStorage`**:
   - Khi nâng cấp lần đầu từ phiên bản HTML cũ, toàn bộ dữ liệu từ `devic_wealth_dashboard_v2` được migrate sang IndexedDB, kiểm tra đối khớp số lượng bản ghi 100%, và vẫn giữ bản gốc ở `localStorage` (`devic_wealth_dashboard_v2_pre_pwa_backup`).
3. **Google Sheets (đồng bộ trung tâm)**:
   - Tab `DEVIC_STATE`, `DEVIC_TaiSan_Thang`, `DEVIC_CoPhieu` tiếp tục làm nguồn đồng bộ giữa iPhone, MacBook và Windows.

---

## 2. Sao lưu thủ công (Xuất JSON & Chụp Snapshot)

- Trên thanh trạng thái đầu trang bấm **Sao lưu dữ liệu**, hoặc vào tab **Dữ Liệu & Sao Lưu → Tải File Sao Lưu Toàn Bộ (JSON)** để tải file `DEVIC_Wealth_Backup.json` về máy / iCloud Drive / Google Drive.
- Bạn cũng có thể bấm **Chụp Bản Sao Lưu Cục Bộ** trong tab 5 để lưu thêm một điểm khôi phục ngay trong IndexedDB.
- **Bảo mật**: File JSON sao lưu **không bao gồm** Gemini/AI API key và mật khẩu `TOKEN` của Apps Script.

---

## 3. Khôi phục dữ liệu từ file JSON

1. Bấm **Khôi phục dữ liệu** trên thanh trạng thái (hoặc nút **Nhập / Khôi Phục Từ File JSON** trong tab **Dữ Liệu & Sao Lưu**).
2. Chọn file `.json` đã sao lưu trước đó.
3. Hệ thống tự kiểm tra cú pháp và cấu trúc hợp lệ (số tháng, số mã cổ phiếu, số lệnh, số đợt cổ tức) rồi hiển thị bảng xác nhận.
4. Khi bạn bấm xác nhận, hệ thống **tự động chụp bản dự phòng của dữ liệu đang có** trước khi nạp dữ liệu mới, giữ nguyên API key và cấu hình Google Sheet hiện tại.

---

## 4. Cơ chế xử lý xung đột giữa nhiều thiết bị

Tình huống: Bạn sửa giao dịch trên **iPhone khi đang offline**, cùng lúc đó trên **MacBook** bạn lại cập nhật số dư tháng khác rồi đẩy lên Google Sheet. Khi iPhone có mạng trở lại:

1. Hàng đợi đồng bộ kéo kiểm tra dữ liệu mới nhất trên Sheet trước khi ghi đè.
2. Nếu phát hiện cả hai thiết bị cùng thay đổi khác biệt, app **tự động lưu backup cả bản trên iPhone lẫn bản trên Google Sheet** vào `IndexedDB -> backups`.
3. Một hộp thoại **Xử lý xung đột dữ liệu** xuất hiện với 3 lựa chọn an toàn:
   - **Gộp thông minh 2 bản (Khuyên dùng)**: Gộp theo mã định danh `_id` từng bản ghi (tài sản tháng, cổ phiếu, nhật ký giao dịch, cổ tức, luận điểm) dựa trên mốc thời gian sửa đổi `_updatedAt` mới nhất — bảo toàn được giao dịch mới nhập ở cả 2 máy.
   - **Giữ bản trên máy & Đẩy lên Sheet**: Dùng bản trên thiết bị hiện tại làm chuẩn (vẫn còn bản Sheet trong kho sao lưu IndexedDB nếu cần lấy lại).
   - **Tải bản Sheet**: Nhận bản từ Google Sheet về thiết bị (vẫn giữ bản máy trong kho sao lưu IndexedDB).
