/**
 * DEVIC Wealth PWA — Mẫu cấu hình tham khảo (không chứa mật khẩu thật)
 * Lưu ý: Người dùng nhập trực tiếp URL Web App & TOKEN trong Tab 5 ("Dữ Liệu & Sao Lưu")
 * của giao diện ứng dụng. Thông tin này chỉ được lưu cục bộ trên thiết bị, KHÔNG bao giờ
 * xuất vào file backup JSON hoặc đẩy lên tab DEVIC_STATE trên Google Sheet.
 */
window.DEVIC_PWA_CONFIG_EXAMPLE = {
  appsScriptWebAppUrl: 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
  appsScriptToken: 'DOI-MAT-KHAU-CUA-BAN',
  autoSync: true,
  coreDividendSheetUrl: 'https://docs.google.com/spreadsheets/d/1NqK2Mcd47l2f5A0E2CHhNZdkkqc7TzEW/edit?usp=sharing',
  pwaVersion: '1.0.0'
};
