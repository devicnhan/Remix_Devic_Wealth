# Danh Sách Thay Đổi So Với File HTML Gốc

Phiên bản PWA được nâng cấp theo nguyên tắc **bảo toàn tối đa mã nguồn gốc**, giữ nguyên 100% giao diện, màu sắc, biểu đồ, công thức tài chính và hệ thống Google Apps Script.

## 1. Những gì ĐƯỢC GIỮ NGUYÊN 100%
- Toàn bộ giao diện 5 tab: **Tháp Tài Sản & Tổng Quan**, **Danh Mục Cổ Phiếu**, **Cổ Tức & Dòng Tiền**, **Cố Vấn AI & Báo Cáo**, **Dữ Liệu & Sao Lưu**.
- Toàn bộ công thức tính Tháp tài sản 4 tầng, phí giao dịch TCBS (`0.03%`), VPS (`0.2%`), thuế bán (`0.1%`), thuế cổ tức tiền mặt (`5%`), lãi/lỗ tạm tính & đã chốt, Profit Factor, Lịch cổ tức 12 tháng, Bộ lọc A+/A Core và tính năng Import Google Sheet CSV.
- Toàn bộ dữ liệu mặc định (`DEFAULT_DATA`) và `GAS_CODE` Google Apps Script (`DEVIC_STATE`, `DEVIC_TaiSan_Thang`, `DEVIC_CoPhieu`, `TOKEN`, action `push`/`pull`/`prices`).
- Toàn bộ Cố vấn AI đa nhà cung cấp (Gemini + Google Search, OpenAI, Claude, DeepSeek, Groq, Cerebras, OpenRouter, Mistral, v.v.) và Widget chat nổi.

## 2. Những phần ĐÃ NÂNG CẤP để thành PWA Offline-First
1. **Đóng gói thư viện offline (`assets/vendor/` & npm bundle)**:
   - Loại bỏ phụ thuộc bắt buộc vào CDN `cdn.jsdelivr.net` và `unpkg.com` khi mất mạng bằng bản `Chart.js` và `Lucide` đóng gói sẵn cục bộ.
2. **Hạ tầng PWA hoàn chỉnh**:
   - Thêm `manifest.json` chuẩn (hỗ trợ standalone, icon `192x192`, `512x512`, `maskable`, `apple-touch-icon.png` 180x180 full-bleed và splash iOS).
   - Thêm `service-worker.js` cache toàn bộ app shell, bỏ qua cache (`NetworkOnly`) đối với Google Apps Script, Google Sheets CSV, các endpoint API giá cổ phiếu và AI API; có banner thông báo khi có bản cập nhật mới mà không xóa dữ liệu người dùng.
   - Thêm nút **Cài App / Cài iPhone** ở thanh đầu trang (tự ẩn khi đã chạy dạng app độc lập `standalone`, hiện hướng dẫn Safari `Share → Add to Home Screen` trên iOS).
3. **Lưu trữ IndexedDB & Migrate an toàn (`assets/js/db.js`)**:
   - Tạo database `devic_wealth_db` gồm 4 store: `state`, `backups`, `syncQueue`, `changelog`.
   - Tự động chuyển dữ liệu cũ từ `localStorage` (`devic_wealth_dashboard_v2` và `devic_chat_v1`) sang IndexedDB có kiểm tra toàn vẹn dữ liệu và lưu bản sao lưu dự phòng trước khi migrate.
4. **Hàng đợi đồng bộ offline (`assets/js/syncQueue.js`)**:
   - Lưu mọi thay đổi vào hàng đợi IndexedDB khi offline, tự gộp thay đổi trùng lặp và tự đẩy lại theo cơ chế exponential backoff khi mạng quay lại hoặc khi mở lại app trên iPhone (`online`, `visibilitychange`, `focus`, `pageshow`). Chỉ xóa khỏi hàng đợi khi Google Apps Script xác nhận `{ ok: true }`.
5. **Phát hiện & xử lý xung đột nhiều thiết bị (`assets/js/conflictResolver.js`)**:
   - Gắn `_id` và `_updatedAt` cho từng bản ghi + `revision` trong `meta` (tương thích hoàn toàn với `DEVIC_STATE` hiện tại).
   - Kiểm tra dữ liệu từ Google Sheet trước khi đẩy đè; tự động chụp 2 bản sao lưu trước khi hiện modal cho người dùng chọn gộp thông minh hoặc giữ một phía.
6. **Thanh trạng thái đồng bộ & Sao lưu/Khôi phục nâng cao**:
   - Bổ sung thanh trạng thái đồng bộ gọn nhẹ (Online / Offline / Đang đồng bộ / Đã đồng bộ / Chờ đồng bộ / Lỗi / Xung đột) kèm nút **Đồng bộ ngay**, **Sao lưu dữ liệu**, **Khôi phục dữ liệu**.
   - Bổ sung chức năng nhập lại file JSON (có kiểm tra schema & sao lưu bản cũ tự động) và danh sách bản sao lưu cục bộ trong Tab 5.
   - Thay thế `confirm`/`prompt` hệ thống bằng modal giao diện Tailwind để hoạt động ổn định trong iPhone Standalone PWA và iframe.
7. **Tối ưu mobile iPhone & Responsive**:
   - Hỗ trợ `viewport-fit=cover`, `env(safe-area-inset-top/bottom)` cho tai thỏ và thanh Home Indicator trên iPhone, chống tự phóng to màn hình khi chạm ô nhập số (`font-size: 16px` trên mobile) và cuộn mượt bảng rộng trên màn hình nhỏ.
