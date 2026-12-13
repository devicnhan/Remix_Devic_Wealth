# Báo Cáo Kiểm Thử (DEVIC Wealth PWA)

## 1. Các hạng mục đã kiểm thử & xác minh tự động trong môi trường phát triển

| Hạng mục | Phương thức kiểm thử | Kết quả | Ghi chú |
|---|---|---|---|
| **Biên dịch Vite + PWA (`npm run build`)** | `vite build` với `vite-plugin-pwa` | **Đạt** | Tạo đầy đủ `dist/index.html`, `dist/manifest.json`, `dist/sw.js`, `dist/workbox-*.js`, `dist/assets/index-*.js` và `dist/assets/index-*.css`. |
| **Kiểm tra kiểu TypeScript (`npm run lint`)** | `tsc --noEmit` | **Đạt (0 lỗi)** | Toàn bộ module `src/pwa/*.ts`, `src/main.ts` sạch lỗi kiểu. |
| **Migrate `localStorage` → `IndexedDB`** | Kiểm thử tự động với `bootOfflineStorage()` + mock IndexedDB & localStorage | **Đạt** | Dữ liệu cũ từ `devic_wealth_dashboard_v2` và `devic_chat_v1` được migrate đủ bản ghi, tạo snapshot `pre_migration`, giữ key dự phòng `devic_wealth_dashboard_v2_pre_pwa_backup`, chạy lần 2 không ghi đè lặp lại (idempotent). |
| **Hàng đợi đồng bộ Offline (`syncQueue`)** | Kiểm thử `OfflineSyncEngine` qua các trạng thái offline → lỗi mạng → `{ ok: true }` | **Đạt** | Nhiều thay đổi liên tiếp lúc offline được gộp (coalesce) thành 1 item; giữ nguyên item khi server lỗi và tăng số lần thử (`attempts`); chỉ xóa khỏi hàng đợi khi nhận `{ ok: true }`. |
| **Phát hiện & Gộp xung đột 2 thiết bị** | Kiểm thử `buildConflictReport()` giữa bản iPhone offline và bản MacBook trên Sheet | **Đạt** | Bảo toàn giao dịch mới của iPhone lẫn đợt cổ tức mới từ MacBook, sinh bản dự phòng trước khi gộp. |
| **Sao lưu & Khôi phục JSON** | Kiểm thử `validateBackupJsonText()` & `createPreImportAndRestore()` | **Đạt** | Từ chối JSON sai cấu trúc; loại bỏ `ai.key` và `sync.token` khỏi bản xuất; tự chụp backup `pre_import` và giữ nguyên cấu hình khóa/Sheet trên thiết bị khi nhập file mới. |
| **Không phụ thuộc CDN khi offline** | Kiểm tra mã nguồn `index.html`, `DEVIC-Wealth-PWA/index.html` & `service-worker.js` | **Đạt** | Không còn `<script>` tải Chart.js hay Lucide từ CDN; toàn bộ asset khai báo trong `APP_SHELL_ASSETS` đều tồn tại thực tế trong `assets/`. |
| **Bảo toàn Google Sheets & Apps Script** | So sánh trực tiếp `GAS_CODE`, tên tab Sheet và link `coreSheetUrl` gốc | **Đạt** | Giữ nguyên `GAS_CODE`, `TOKEN`, `DEVIC_STATE`, `DEVIC_TaiSan_Thang`, `DEVIC_CoPhieu` và link Google Sheet lọc Core mặc định. |

---

## 2. Các hạng mục CHƯA thể chạy trực tiếp trên phần cứng thật (Cần kiểm tra sau khi deploy HTTPS)

Các bước dưới đây phụ thuộc vào trình duyệt thật trên iPhone và Google Apps Script thật của người dùng:

1. **Cài đặt trên iPhone Safari thật (`Share → Add to Home Screen`)**:
   - Kiểm tra hiển thị icon `180x180`, splash screen khi mở app từ màn hình chính, ẩn thanh địa chỉ Safari (`standalone`), và vùng an toàn tai thỏ / Dynamic Island trên máy iOS thật.
2. **Thao tác Chế độ máy bay thật trên iOS**:
   - Mở app từ Home Screen khi bật Airplane Mode, thêm/sửa giao dịch, đóng app hoàn toàn rồi mở lại để xác nhận IndexedDB & Service Worker giữ phiên mượt trên Safari thật.
3. **Đồng bộ End-to-End với Google Apps Script thật**:
   - Kết nối URL Web App `/exec` + `TOKEN` thật của bạn, sửa offline trên điện thoại rồi bật lại 4G/Wi-Fi để xác nhận dữ liệu tự đẩy lên 3 tab `DEVIC_STATE`, `DEVIC_TaiSan_Thang`, `DEVIC_CoPhieu`.
4. **Cài đặt Desktop trên Chrome / Edge (Windows & macOS) và Safari (macOS)**:
   - Xác nhận hộp thoại `beforeinstallprompt` / nút **Add to Dock** hiển thị đúng trên tên miền HTTPS thực tế.

---

## 3. Hạn chế còn tồn tại đã ghi nhận

- iOS Safari không cho web chạy nền `Background Sync` liên tục khi đóng app hẳn; hệ thống xử lý bằng cách tự kích hoạt hàng đợi đồng bộ ngay khi có mạng, khi mở app hoặc chuyển lại vào tab app (`visibilitychange`, `focus`, `pageshow`), và qua nút **Đồng bộ ngay**.
- Tra cứu giá cổ phiếu tự động và Cố vấn AI trực tuyến yêu cầu Internet; khi offline app vẫn giữ giá đã lưu để toàn bộ bảng biểu & phép tính hoạt động không gián đoạn.
- Phông chữ Google Fonts (`Inter`, `JetBrains Mono`) được cache sau lần mở online đầu tiên; nếu máy lần đầu mở trong trạng thái không có mạng sẽ dùng font hệ thống dự phòng.
