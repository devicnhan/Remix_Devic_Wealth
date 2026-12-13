# DEVIC Wealth — Progressive Web App (PWA Offline-First)

Phiên bản nâng cấp hoàn chỉnh của **DEVIC Wealth & Portfolio Dashboard** thành **Progressive Web App (PWA)** hoạt động **offline-first** trên **iPhone (iOS Safari)**, **MacBook (macOS)** và **Windows**, đồng thời giữ nguyên 100% giao diện, biểu đồ, công thức tính toán và hệ thống đồng bộ **Google Sheets + Google Apps Script** hiện có.

## 1. Cấu trúc thư mục

```text
DEVIC-Wealth-PWA/
├── index.html                  # Giao diện giữ nguyên + thẻ PWA, thanh Sync Status & modal an toàn
├── manifest.json               # Web App Manifest (standalone, icons 192/512/maskable)
├── service-worker.js           # Cache app shell offline, bỏ qua cache cho API Sheet / AI / Chứng khoán
├── config.example.js           # Mẫu tham khảo cấu hình (không chứa secret)
├── README.md                   # Tổng quan, cài đặt đa nền tảng & Google Sheets
├── DEPLOY.md                   # Hướng dẫn deploy HTTPS (Cloudflare Pages, Vercel, GitHub Pages)
├── BACKUP.md                   # Hướng dẫn sao lưu, khôi phục JSON & xử lý xung đột
├── CHANGELOG_PWA.md            # Danh sách thay đổi chi tiết so với file HTML gốc
├── TEST_REPORT.md              # Báo cáo kiểm thử thực tế & các hạng mục cần kiểm tra trên iPhone thật
└── assets/
    ├── css/dashboard.css       # CSS gốc + tối ưu safe-area & responsive cho iPhone
    ├── vendor/
    │   ├── chart.umd.min.js    # Chart.js chạy hoàn toàn offline (không phụ thuộc CDN)
    │   └── lucide.min.js       # Bộ icon Lucide chạy hoàn toàn offline
    ├── icons/
    │   ├── apple-touch-icon.png        # 180x180 full-bleed cho iOS Home Screen
    │   ├── pwa-192x192.png
    │   ├── pwa-512x512.png
    │   ├── pwa-maskable-512x512.png    # Icon maskable cho Android/Desktop
    │   ├── splash-iphone-1170x2532.png
    │   ├── favicon.png
    │   └── icon.svg
    └── js/
        ├── main.js
        ├── dashboardCore.js
        ├── db.js               # IndexedDB (state, backups, syncQueue, changelog) + migrate localStorage
        ├── syncQueue.js        # Hàng đợi đồng bộ bền vững, tự thử lại khi có mạng / mở app
        ├── conflictResolver.js # Phát hiện & gộp xung đột không mất lịch sử giao dịch
        ├── backupRestore.js    # Kiểm tra schema JSON & khôi phục an toàn
        ├── modals.js           # Modal xác nhận, hướng dẫn iPhone & xử lý xung đột
        └── pwaLifecycle.js     # Đăng ký Service Worker, thông báo cập nhật & nút Cài App
```

## 2. Hướng dẫn cài đặt lên từng thiết bị

> Lưu ý quan trọng: PWA và Service Worker chỉ hoạt động qua **HTTPS** hoặc **localhost**. Không mở trực tiếp bằng `file://` làm phương thức sử dụng chính.

### iPhone (iOS Safari)
1. Mở địa chỉ HTTPS đã triển khai bằng trình duyệt **Safari** (không mở bằng trình duyệt tích hợp trong Zalo hoặc Messenger).
2. Chạm biểu tượng **Chia sẻ (Share)** ở thanh dưới cùng Safari (hình ô vuông có mũi tên hướng lên).
3. Chọn **Thêm vào MH chính (Add to Home Screen)** → chạm **Thêm (Add)**.
4. Mở ứng dụng từ biểu tượng **DEVIC Wealth** trên màn hình chính. App chạy toàn màn hình như ứng dụng độc lập và mở/nhập/sửa dữ liệu bình thường ngay cả khi bật Chế độ máy bay.

### MacBook (macOS)
- **Chrome / Edge**: Mở URL HTTPS → bấm biểu tượng **Cài đặt (+)** bên phải thanh địa chỉ hoặc bấm nút **Cài App** trên thanh tiêu đề → xác nhận **Install**.
- **Safari (macOS Sonoma trở lên)**: Mở URL → trên thanh menu chọn **File → Add to Dock…** để ghim thành ứng dụng độc lập trên Dock.

### Máy tính Windows
- **Chrome / Microsoft Edge**: Mở URL HTTPS → bấm nút **Cài đặt** trên thanh địa chỉ (hoặc nút **Cài App** trong ứng dụng) → chọn **Install**. Ứng dụng sẽ có shortcut riêng trên Desktop / Start Menu và cửa sổ độc lập.

## 3. Kết nối hệ thống Google Sheets hiện có

Hệ thống **Google Apps Script + `TOKEN` + `DEVIC_STATE` / `DEVIC_TaiSan_Thang` / `DEVIC_CoPhieu`** được giữ nguyên hoàn toàn:
1. Mở tab **Dữ Liệu & Sao Lưu** trong app.
2. Nhập **URL Web App** (`/exec`) và **Mật khẩu (`TOKEN`)** đã triển khai trên Google Apps Script của bạn.
3. Bấm **Lưu & kết nối**.
4. Nếu bạn đã deploy Google Apps Script từ trước với bảng tính hiện tại, **không cần sửa lại Apps Script**.

## 4. Hạn chế kỹ thuật còn tồn tại

1. **Background Sync trên iOS Safari**: Apple iOS hạn chế API Background Sync chạy ngầm khi đóng app hoàn toàn. Để khắc phục, ứng dụng tự động kích hoạt đồng bộ ngay khi có mạng (`online`), khi bạn mở lại app (`visibilitychange`, `focus`, `pageshow`) hoặc bấm **Đồng bộ ngay**.
2. **Dữ liệu giá cổ phiếu & AI khi offline**: Khi mất mạng, biểu đồ, tính toán tài sản, nhập/sửa/xóa giao dịch, cổ tức đều hoạt động 100%, nhưng tra cứu giá cổ phiếu realtime và Cố vấn AI trực tuyến cần Internet.
3. **CORS của một số API chứng khoán công cộng**: Nếu trình duyệt chặn CORS trực tiếp, hãy giữ kết nối Google Apps Script (hàm `prices_` chạy phía server Google) hoặc dùng Google Sheets CSV / Dán nhanh bảng giá như thiết kế gốc.
4. **Google Fonts**: Font Inter & JetBrains Mono được Service Worker cache khi truy cập online lần đầu; nếu thiết bị mở lần đầu trong trạng thái offline hoàn toàn sẽ dùng font hệ thống tương đương (`sans-serif` / `monospace`).
