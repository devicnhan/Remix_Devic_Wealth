# Hướng Dẫn Triển Khai HTTPS (Deploy DEVIC Wealth PWA)

Để cài đặt được lên iPhone (`Add to Home Screen`), macOS và Windows với Service Worker hoạt động đầy đủ offline, bạn **bắt buộc phải phục vụ thư mục `DEVIC-Wealth-PWA/` qua HTTPS** (hoặc `http://localhost` khi chạy thử trên máy).

---

## Cách 1 (Khuyên dùng): Cloudflare Pages — Miễn phí, nhanh, HTTPS tự động

Cloudflare Pages không giới hạn băng thông miễn phí, có HTTP/3 và hỗ trợ kéo thả thư mục trực tiếp mà không cần cài công cụ build.

### Bước 1: Chuẩn bị
- Giải nén file `DEVIC-Wealth-PWA.zip` thành thư mục `DEVIC-Wealth-PWA/`.
- Đảm bảo trong thư mục giải nén có ngay file `index.html`, `manifest.json`, `service-worker.js` và thư mục `assets/`.

### Bước 2: Deploy bằng giao diện web (Direct Upload)
1. Truy cập `https://dash.cloudflare.com` → đăng nhập hoặc tạo tài khoản miễn phí.
2. Ở menu trái chọn **Workers & Pages → Create → Pages → Drag and drop your files**.
3. Đặt tên dự án (ví dụ `devic-wealth`) → bấm **Create project**.
4. Kéo thả toàn bộ thư mục **`DEVIC-Wealth-PWA`** vào vùng upload → bấm **Deploy site**.
5. Sau vài giây, Cloudflare cấp địa chỉ HTTPS dạng `https://devic-wealth.pages.dev`.

> Mẹo bảo mật: Google Sheets chỉ đồng bộ khi có **URL Apps Script** và **TOKEN** của riêng bạn (nhập ngay trên thiết bị, không lưu trong source code). Tuy nhiên bạn vẫn có thể bật **Cloudflare Access** nếu muốn thêm lớp đăng nhập trước khi mở trang.

---

## Cách 2: GitHub Pages

1. Tạo repository mới trên GitHub (ví dụ `devic-wealth-pwa`).
2. Upload toàn bộ nội dung bên trong thư mục `DEVIC-Wealth-PWA/` lên nhánh `main` (lưu ý `index.html`, `manifest.json`, `service-worker.js` nằm ở thư mục gốc của repo hoặc thư mục `/docs`).
3. Vào **Settings → Pages → Build and deployment → Source: Deploy from a branch (`main` / root)**.
4. Đợi 1–2 phút, mở URL `https://<username>.github.io/devic-wealth-pwa/`.
5. Vì `manifest.json` và `service-worker.js` dùng đường dẫn tương đối (`./`), app chạy tốt cả ở thư mục con `/devic-wealth-pwa/`.

---

## Cách 3: Vercel hoặc Netlify

- **Netlify Drop**: Truy cập `https://app.netlify.com/drop` → kéo thả thư mục `DEVIC-Wealth-PWA` là có HTTPS ngay lập tức.
- **Vercel CLI**:
  ```bash
  cd DEVIC-Wealth-PWA
  npx vercel --prod
  ```

---

## Chạy thử trên máy cá nhân (Localhost)

Không mở trực tiếp `index.html` bằng `file://`. Hãy chạy một static server local:

```bash
# Cách A: dùng Node.js
npx serve DEVIC-Wealth-PWA -l 3000

# Cách B: dùng Python 3
python3 -m http.server 3000 --directory DEVIC-Wealth-PWA
```

Sau đó mở trình duyệt tại `http://localhost:3000` (Service Worker hoạt động bình thường trên `localhost`).
