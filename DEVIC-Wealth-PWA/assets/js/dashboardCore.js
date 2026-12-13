import {
  bootOfflineStorage,
  ensureRecordIds,
  mirrorStateToLocalStorage,
  persistOfflineState,
  saveBackupSnapshot,
  stripSecretsForBackup
} from "./db.js";
import { OfflineSyncEngine } from "./syncQueue.js";
import {
  createPreImportAndRestore,
  getBackupList,
  restoreFromSnapshotId,
  validateBackupJsonText
} from "./backupRestore.js";
import {
  showConflictResolutionModal,
  showImportBackupConfirmModal,
  showPwaConfirmModal,
  showPwaPromptModal
} from "./modals.js";
const STORAGE_KEY = "devic_wealth_dashboard_v2";
const LUCIDE_ICON_FALLBACKS = {
  "message-square-sparkles": "message-square",
  "bot-message-square": "message-square",
  "candlestick-chart": "bar-chart-2",
  "chart-candlestick": "bar-chart-2"
};
function safeCreateIcons() {
  if (!window.lucide || typeof lucide.createIcons !== "function") return;
  try {
    document.querySelectorAll("[data-lucide]").forEach((el) => {
      const name = el.getAttribute("data-lucide");
      if (name && LUCIDE_ICON_FALLBACKS[name]) el.setAttribute("data-lucide", LUCIDE_ICON_FALLBACKS[name]);
    });
    lucide.createIcons();
  } catch (e) {
    console.info("lucide icons skipped", e && e.message);
  }
}
const DEFAULT_PRICE_ENGINE = {
  enableApi: true,
  corsProxy: "",
  enableFeed: false,
  feedUrl: "",
  refreshIntervalMs: 0,
  lastUpdated: null,
  status: "idle",
  statusMessage: "Sẵn sàng đồng bộ giá"
};
const DEFAULT_DATA = {
  selectedMonthId: "2026-06",
  coreSheetUrl: "https://docs.google.com/spreadsheets/d/1NqK2Mcd47l2f5A0E2CHhNZdkkqc7TzEW/edit?usp=sharing",
  ai: { model: "gemini-3-flash-preview", key: "", backupToSheet: true },
  sync: { url: "", token: "", auto: true },
  meta: { updatedAt: 0 },
  priceEngine: { ...DEFAULT_PRICE_ENGINE },
  monthlyAssets: [
    {
      id: "2025-10",
      label: "Tháng 10/2025",
      cash: 0,
      gold: 20525e4,
      insurance: 75e5,
      savings: 8e7,
      bonds: 0,
      stocks: 90083418,
      fundTcbs: 58304246,
      fundTopi: 51482777,
      crypto: 0,
      note: "Cơ cấu cuối 2025: Nắm giữ 1 SJC + 5 chỉ Doji (205.25tr), tiết kiệm 80tr, cổ phiếu 90tr và CCQ ~110tr."
    },
    {
      id: "2026-01",
      label: "Tháng 01/2026",
      cash: 0,
      gold: 23875e4,
      insurance: 75e5,
      savings: 5e7,
      bonds: 10175039,
      stocks: 144225e3,
      fundTcbs: 84713526,
      fundTopi: 312e4,
      crypto: 0,
      note: "Đầu năm 2026: Chuyển bớt CCQ Topi sang CCQ TCBS & tăng tỷ trọng cổ phiếu lên 144.2tr."
    },
    {
      id: "2026-03",
      label: "Tháng 03/2026",
      cash: 0,
      gold: 271e6,
      insurance: 75e5,
      savings: 5e7,
      bonds: 10175039,
      stocks: 139e6,
      fundTcbs: 995e5,
      fundTopi: 3124e3,
      crypto: 0,
      note: "Giá vàng tăng đỉnh 271tr; tận dụng nhịp sập do chiến tranh Iran để mua tích sản HPG, TCB, VPB, TPB."
    },
    {
      id: "2026-04",
      label: "Tháng 04/2026",
      cash: 35e6,
      gold: 171e6,
      insurance: 75e5,
      savings: 5e7,
      bonds: 10175039,
      stocks: 15e7,
      fundTcbs: 103e6,
      fundTopi: 2992843,
      crypto: 25e6,
      note: "Bán 5 chỉ vàng Doji chốt lời, giữ 35tr tiền mặt và phân bổ 25tr đầu tiên vào Crypto."
    },
    {
      id: "2026-05",
      label: "Tháng 05/2026",
      cash: 35e6,
      gold: 162e6,
      insurance: 75e5,
      savings: 5e7,
      bonds: 10175039,
      stocks: 15335e4,
      fundTcbs: 1035e5,
      fundTopi: 3059e3,
      crypto: 32e6,
      note: "Tiếp tục tích sản DPM theo chu kỳ lạm phát & nâng tỷ trọng Crypto lên 32tr."
    },
    {
      id: "2026-06",
      label: "Tháng 06 – 11/2026 (Hiện tại)",
      cash: 5e7,
      gold: 0,
      insurance: 75e5,
      savings: 2e8,
      bonds: 10175039,
      stocks: 16e7,
      fundTcbs: 915e5,
      fundTopi: 3059e3,
      crypto: 42e6,
      note: "Bán 1 SJC 162tr, tháo chạy thị trường vàng, vào tiết kiệm 6 tháng 200tr, tiền mặt 50tr và Crypto 42tr."
    }
  ],
  openPositions: [
    { ticker: "DPM", broker: "TCBS & VPS", sector: "Dầu khí & Phân bón", qty: 1912, divQty: 0, avgCost: 20906, marketPrice: 17e3, refPrice: 17e3, priceSource: "Sao kê TCBS", reason: "Tích sản 12 nhịp từ T6–T12/2026 (tổng 1,912 cp), nhận cổ tức tiền mặt T9/2026." },
    { ticker: "HPG", broker: "TCBS & VPS", sector: "Công nghiệp & VLXD", qty: 1379, divQty: 485, avgCost: 20248, marketPrice: 19900, refPrice: 19900, priceSource: "Sao kê TCBS", reason: "Đầu ngành thép (Dung Quất 2), mua bổ sung 79 cp (20/07) & 100 cp (02/10) + 485 cp cổ tức." },
    { ticker: "MBB", broker: "TCBS", sector: "Ngân hàng", qty: 1100, divQty: 60, avgCost: 19093, marketPrice: 19050, refPrice: 19050, priceSource: "Sao kê TCBS", reason: "Mua mạnh 700 cp trong T9–T10/2026 vùng 19k–20k + 60 cp cổ tức. ROE top đầu ngành." },
    { ticker: "VPB", broker: "TCBS", sector: "Ngân hàng", qty: 700, divQty: 182, avgCost: 27243, marketPrice: 25900, refPrice: 25900, priceSource: "Sao kê TCBS", reason: "Mua thêm 200 cp (04/06 @ 26.35k, 20/07 @ 25.9k) + 182 cp cổ tức chia tách." },
    { ticker: "SAB", broker: "VPS", sector: "Tiêu dùng", qty: 400, divQty: 0, avgCost: 45800, marketPrice: 54500, refPrice: 54500, priceSource: "Tham chiếu", reason: "Mua tích sản ngành tiêu dùng bên VPS, cổ tức tiền mặt rất cao (1.14tr T8/2026)." },
    { ticker: "VCG", broker: "TCBS", sector: "Công nghiệp & VLXD", qty: 550, divQty: 48, avgCost: 16670, marketPrice: 13250, refPrice: 13250, priceSource: "Sao kê TCBS", reason: "Mua thêm 50 cp (02/11 @ 14.7k) & 100 cp (08/12 @ 13.25k) + 48 cp cổ tức." },
    { ticker: "VNM", broker: "TCBS", sector: "Tiêu dùng", qty: 200, divQty: 131, avgCost: 53102, marketPrice: 54200, refPrice: 54200, priceSource: "Sao kê TCBS", reason: "Mua thêm 100 cp ngày 12/11/2026 @ 54,200đ (tổng 331 cp), cổ tức tiền mặt đều." },
    { ticker: "SHB", broker: "TCBS", sector: "Ngân hàng", qty: 600, divQty: 0, avgCost: 12093, marketPrice: 10450, refPrice: 10450, priceSource: "Sao kê TCBS", reason: "Mở vị thế mới 4 nhịp từ T9–T11/2026 (300 @ 11.65k, 200 @ 10.2k, 100 @ 10.45k)." },
    { ticker: "PLX", broker: "TCBS", sector: "Dầu khí & Phân bón", qty: 200, divQty: 0, avgCost: 37886, marketPrice: 36500, refPrice: 36500, priceSource: "Sao kê TCBS", reason: "Mua thêm 100 cp ngày 15/07/2026 @ 36,500đ nâng tổng nắm giữ lên 200 cp." },
    { ticker: "TPB", broker: "TCBS", sector: "Ngân hàng", qty: 400, divQty: 75, avgCost: 12841, marketPrice: 11900, refPrice: 11900, priceSource: "Sao kê TCBS", reason: "Mua thêm 100 cp (16/09 @ 14.1k) & 100 cp (02/10 @ 11.9k) + 75 cp cổ tức." },
    { ticker: "QNS", broker: "TCBS", sector: "Tiêu dùng", qty: 100, divQty: 0, avgCost: 47614, marketPrice: 47600, refPrice: 47600, priceSource: "Sao kê TCBS", reason: "Mua mới 100 cp ngày 27/11/2026 @ 47,600đ theo bộ lọc A Core để lấp cổ tức T1, T4, T8." },
    { ticker: "TCB", broker: "TCBS", sector: "Ngân hàng", qty: 100, divQty: 50, avgCost: 29159, marketPrice: 29150, refPrice: 29150, priceSource: "Sao kê TCBS", reason: "Chốt lời 100 cp cũ (07/07 @ 33.85k), mua lại 100 cp mới (23/07 @ 29.15k) + 50 cp cổ tức." },
    { ticker: "VHC", broker: "TCBS", sector: "Thủy sản / Khác", qty: 50, divQty: 0, avgCost: 48515, marketPrice: 48500, refPrice: 48500, priceSource: "Sao kê TCBS", reason: "Mua thăm dò 50 cp ngày 02/12/2026 @ 48,500đ." },
    { ticker: "IDI", broker: "VPS", sector: "Thủy sản / Khác", qty: 100, divQty: 0, avgCost: 7170, marketPrice: 6850, refPrice: 6850, priceSource: "Tham chiếu", reason: "Giữ lại 100 cp bên VPS theo dõi." }
  ],
  realizedStats: {
    netProfit: 29020995,
    grossProfit: 29671014,
    totalWins: 37189208,
    totalLosses: -8168213
  },
  tradeLog: [
    { date: "08/12/2026", broker: "TCBS", ticker: "VCG", qty: 100, buyPrice: 13254, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản hạ giá vốn @ 13,250đ (Phí 397đ - 0.03%)." },
    { date: "08/12/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 17005, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 17,000đ (Phí 510đ - 0.03%)." },
    { date: "02/12/2026", broker: "TCBS", ticker: "VHC", qty: 50, buyPrice: 48515, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua mới 50 cp (3+10+37 cp) @ 48,500đ (Tổng phí 727đ)." },
    { date: "27/11/2026", broker: "TCBS", ticker: "QNS", qty: 100, buyPrice: 47614, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua mới mã cổ tức A Core @ 47,600đ lấp dòng tiền T1, T4, T8 (Phí 1,428đ)." },
    { date: "27/11/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 17605, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 17,600đ (Phí 528đ)." },
    { date: "25/11/2026", broker: "TCBS", ticker: "SHB", qty: 100, buyPrice: 10453, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 10,450đ (Phí 313đ)." },
    { date: "19/11/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 18506, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 18,500đ (Phí 555đ)." },
    { date: "17/11/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 19206, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 19,200đ (Phí 576đ)." },
    { date: "12/11/2026", broker: "TCBS", ticker: "VNM", qty: 100, buyPrice: 54216, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 54,200đ (Phí 1,626đ)." },
    { date: "02/11/2026", broker: "TCBS", ticker: "VCG", qty: 50, buyPrice: 14704, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản 50 cp @ 14,700đ (Phí 220đ)." },
    { date: "02/11/2026", broker: "TCBS", ticker: "DPM", qty: 300, buyPrice: 20056, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua 3 lệnh 100 cp @ 20,000đ - 20,100đ (Tổng phí 1,804đ)." },
    { date: "13/10/2026", broker: "TCBS", ticker: "MBB", qty: 600, buyPrice: 19056, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản 600 cp @ 19,050đ (Phí 3,429đ)." },
    { date: "09/10/2026", broker: "TCBS", ticker: "SHB", qty: 200, buyPrice: 10203, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua 2 lệnh 100 cp @ 10,200đ (Tổng phí 612đ)." },
    { date: "08/10/2026", broker: "TCBS", ticker: "NAB", qty: 200, buyPrice: 11101, sellPrice: 12700, netPnl: 316498, status: "WIN", note: "Chốt lời 200 cp NAB @ 12,700đ (Phí 762đ, Thuế 2,540đ)." },
    { date: "07/10/2026", broker: "TCBS", ticker: "NAB", qty: 56, buyPrice: 11101, sellPrice: 12700, netPnl: 79119, status: "WIN", note: "Chốt lời lô lẻ 56 cp NAB @ 12,700đ (4 khớp)." },
    { date: "02/10/2026", broker: "TCBS", ticker: "TPB", qty: 100, buyPrice: 11904, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 11,900đ (Phí 357đ)." },
    { date: "02/10/2026", broker: "TCBS", ticker: "HPG", qty: 100, buyPrice: 19906, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 19,900đ (Phí 597đ)." },
    { date: "23/09/2026", broker: "TCBS", ticker: "SHB", qty: 300, buyPrice: 11653, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mở vị thế 300 cp @ 11,650đ (Phí 1,048đ)." },
    { date: "22/09/2026", broker: "TCBS", ticker: "MBB", qty: 100, buyPrice: 20006, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 20,000đ (Phí 600đ)." },
    { date: "16/09/2026", broker: "TCBS", ticker: "TPB", qty: 100, buyPrice: 14104, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 14,100đ (Phí 423đ)." },
    { date: "19/08/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 22257, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 22,250đ (Phí 667đ)." },
    { date: "19/08/2026", broker: "TCBS", ticker: "DPM", qty: 600, buyPrice: 21656, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua mạnh 600 cp trước chốt quyền cổ tức @ 21,650đ (Phí 3,897đ)." },
    { date: "23/07/2026", broker: "TCBS", ticker: "TCB", qty: 100, buyPrice: 29159, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua lại 100 cp TCB @ 29,150đ (Phí 874đ)." },
    { date: "23/07/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 22207, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 22,200đ (Phí 666đ)." },
    { date: "20/07/2026", broker: "TCBS", ticker: "VPB", qty: 100, buyPrice: 25908, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 25,900đ (Phí 777đ)." },
    { date: "20/07/2026", broker: "TCBS", ticker: "HPG", qty: 79, buyPrice: 21106, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua 79 cp (1+24+54 cp) @ 21,100đ (Tổng phí 500đ)." },
    { date: "15/07/2026", broker: "TCBS", ticker: "PLX", qty: 100, buyPrice: 36511, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 36,500đ (Phí 1,095đ)." },
    { date: "15/07/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 23857, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 23,850đ (Phí 715đ)." },
    { date: "07/07/2026", broker: "TCBS", ticker: "TCB", qty: 100, buyPrice: 28409, sellPrice: 33850, netPnl: 539700, status: "WIN", note: "Chốt lời 100 cp TCB @ 33,850đ (Phí 1,015đ, Thuế 3,385đ)." },
    { date: "09/06/2026", broker: "TCBS", ticker: "DPM", qty: 100, buyPrice: 24407, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 24,400đ (Phí 732đ)." },
    { date: "04/06/2026", broker: "TCBS", ticker: "VPB", qty: 100, buyPrice: 26358, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản @ 26,350đ (Phí 790đ)." },
    { date: "16/04/2026", broker: "TCBS", ticker: "PLX", qty: 100, buyPrice: 39250, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua lại vòng mới ở hỗ trợ 39.25 sau khi chốt lời đỉnh 58.3." },
    { date: "06/03/2026", broker: "TCBS", ticker: "HPG", qty: 400, buyPrice: 27350, sellPrice: 0, netPnl: 0, status: "OPEN", note: "Mua tích sản vùng điều chỉnh chiến tranh Iran." },
    { date: "27/02/2026", broker: "TCBS", ticker: "PLX", qty: 100, buyPrice: 34400, sellPrice: 58300, netPnl: 2378330, status: "WIN", note: "Lãi +69.1% hưởng lợi giá dầu khí." },
    { date: "22/08/2025", broker: "VPS", ticker: "VPB", qty: 500, buyPrice: 17618, sellPrice: 36200, netPnl: 9245750, status: "WIN", note: "Chốt lời +104.96% sau khi thấy quay đầu từ đỉnh 38, thoát gấp trước khi sàn." },
    { date: "10/08/2025", broker: "TCBS", ticker: "HPG", qty: 500, buyPrice: 21500, sellPrice: 27800, netPnl: 3122200, status: "WIN", note: "Chốt lời 500 cp sau chốt quyền cổ tức cổ phiếu." },
    { date: "28/07/2025", broker: "VPS", ticker: "VPB", qty: 500, buyPrice: 17618, sellPrice: 23400, netPnl: 2836750, status: "WIN", note: "Chốt lời +32.2% khi thấy tăng đột ngột." },
    { date: "14/07/2025", broker: "VPS", ticker: "CTG", qty: 158, buyPrice: 24768, sellPrice: 44020, netPnl: 3024171, status: "WIN", note: "Chốt lời phần còn lại CTG mức +77.4%." },
    { date: "04/04/2025", broker: "VPS", ticker: "CTG", qty: 400, buyPrice: 24768, sellPrice: 38e3, netPnl: 5225800, status: "WIN", note: "Chốt lời +52.75% sóng ngân hàng." },
    { date: "12/11/2024", broker: "VPS", ticker: "IDI", qty: 1200, buyPrice: 11850, sellPrice: 8200, netPnl: -4408500, status: "LOSS", note: "Cắt lỗ dứt khoát nhóm thủy sản suy yếu, bài học không trung bình giá xuống mã đầu cơ." }
  ],
  dividends: [
    { date: "30/10/2026", monthNum: 10, ticker: "TCB", broker: "TCBS", type: "Cổ phiếu", rate: "50.0%", shares: 100, netCash: 0, stockReceived: 50, note: "Giá 21.65 (Còn lại 150 cp)" },
    { date: "14/10/2026", monthNum: 10, ticker: "TPB", broker: "TCBS", type: "Tiền mặt", rate: "5.0%", shares: 500, netCash: 237500, stockReceived: 0, note: "" },
    { date: "14/10/2026", monthNum: 10, ticker: "TPB", broker: "TCBS", type: "Cổ phiếu", rate: "15.0%", shares: 500, netCash: 0, stockReceived: 75, note: "" },
    { date: "25/09/2026", monthNum: 9, ticker: "VPB", broker: "TCBS", type: "Cổ phiếu", rate: "26.04%", shares: 700, netCash: 0, stockReceived: 182, note: "" },
    { date: "22/09/2026", monthNum: 9, ticker: "DPM", broker: "TCBS", type: "Tiền mặt", rate: "15.0%", shares: 412, netCash: 587100, stockReceived: 0, note: "" },
    { date: "22/09/2026", monthNum: 9, ticker: "DPM", broker: "VPS", type: "Tiền mặt", rate: "15.0%", shares: 300, netCash: 427500, stockReceived: 0, note: "" },
    { date: "28/08/2026", monthNum: 8, ticker: "SAB", broker: "VPS", type: "Tiền mặt", rate: "30.0%", shares: 400, netCash: 114e4, stockReceived: 0, note: "" },
    { date: "20/08/2026", monthNum: 8, ticker: "PLX", broker: "TCBS", type: "Tiền mặt", rate: "12.0%", shares: 200, netCash: 228e3, stockReceived: 0, note: "" },
    { date: "14/08/2026", monthNum: 8, ticker: "VCG", broker: "TCBS", type: "Tiền mặt", rate: "8.0%", shares: 400, netCash: 304e3, stockReceived: 0, note: "" },
    { date: "14/08/2026", monthNum: 8, ticker: "VCG", broker: "TCBS", type: "Cổ phiếu", rate: "8.0%", shares: 400, netCash: 0, stockReceived: 32, note: "" },
    { date: "11/08/2026", monthNum: 8, ticker: "MBB", broker: "TCBS", type: "Cổ phiếu", rate: "15.0%", shares: 400, netCash: 0, stockReceived: 60, note: "" },
    { date: "17/07/2026", monthNum: 7, ticker: "VNM", broker: "TCBS", type: "Tiền mặt", rate: "18.5%", shares: 200, netCash: 351500, stockReceived: 0, note: "Đợt 2/2025" },
    { date: "17/07/2026", monthNum: 7, ticker: "MBB", broker: "TCBS", type: "Tiền mặt", rate: "10.0%", shares: 400, netCash: 38e4, stockReceived: 0, note: "" },
    { date: "10/06/2026", monthNum: 6, ticker: "TCB", broker: "TCBS", type: "Tiền mặt", rate: "7.0%", shares: 100, netCash: 66500, stockReceived: 0, note: "" },
    { date: "04/06/2026", monthNum: 6, ticker: "PAN", broker: "TCBS", type: "Cổ phiếu", rate: "20.0%", shares: 53, netCash: 0, stockReceived: 11, note: "" },
    { date: "03/06/2026", monthNum: 6, ticker: "HPG", broker: "VPS", type: "Tiền mặt", rate: "5.0%", shares: 732, netCash: 347700, stockReceived: 0, note: "" },
    { date: "03/06/2026", monthNum: 6, ticker: "HPG", broker: "VPS", type: "Cổ phiếu", rate: "10.0%", shares: 732, netCash: 0, stockReceived: 73, note: "" },
    { date: "03/06/2026", monthNum: 6, ticker: "HPG", broker: "TCBS", type: "Tiền mặt", rate: "5.0%", shares: 680, netCash: 323e3, stockReceived: 0, note: "" },
    { date: "03/06/2026", monthNum: 6, ticker: "HPG", broker: "TCBS", type: "Cổ phiếu", rate: "10.0%", shares: 680, netCash: 0, stockReceived: 68, note: "" },
    { date: "25/05/2026", monthNum: 5, ticker: "VPB", broker: "TCBS", type: "Tiền mặt", rate: "5.0%", shares: 500, netCash: 237500, stockReceived: 0, note: "" },
    { date: "25/05/2026", monthNum: 5, ticker: "VPB", broker: "VPS", type: "Tiền mặt", rate: "5.0%", shares: 150, netCash: 71250, stockReceived: 0, note: "" },
    { date: "25/03/2026", monthNum: 3, ticker: "HDG", broker: "VPS", type: "Tiền mặt", rate: "5.0%", shares: 22, netCash: 10450, stockReceived: 0, note: "" },
    { date: "11/2025", monthNum: 11, ticker: "SAB", broker: "VPS", type: "Tiền mặt", rate: "20.0%", shares: 400, netCash: 76e4, stockReceived: 0, note: "" },
    { date: "24/10/2025", monthNum: 10, ticker: "VNM", broker: "TCBS", type: "Tiền mặt", rate: "25.0%", shares: 100, netCash: 237500, stockReceived: 0, note: "Đã dùng (Nạp Vina)" },
    { date: "24/10/2025", monthNum: 10, ticker: "VNM", broker: "TCBS", type: "Tiền mặt", rate: "3.5%", shares: 100, netCash: 33250, stockReceived: 0, note: "Đã dùng (Nạp Vina)" },
    { date: "03/09/2025", monthNum: 9, ticker: "DPM", broker: "VPS", type: "Tiền mặt", rate: "15.0%", shares: 100, netCash: 142500, stockReceived: 0, note: "" },
    { date: "05/08/2025", monthNum: 8, ticker: "VCG", broker: "VPS", type: "Cổ phiếu", rate: "8.0%", shares: 200, netCash: 0, stockReceived: 16, note: "Bán chốt lời sau chia giá 22.65" },
    { date: "15/07/2025", monthNum: 7, ticker: "HPG", broker: "TCBS", type: "Cổ phiếu", rate: "20.0%", shares: 900, netCash: 0, stockReceived: 180, note: "Bán chốt lời 500cp sau chốt quyền" },
    { date: "15/07/2025", monthNum: 7, ticker: "HPG", broker: "VPS", type: "Cổ phiếu", rate: "20.0%", shares: 822, netCash: 0, stockReceived: 164, note: "" },
    { date: "11/07/2025", monthNum: 7, ticker: "HDG", broker: "VPS", type: "Cổ phiếu", rate: "10.0%", shares: 220, netCash: 0, stockReceived: 22, note: "Bán chốt lời 220cp giá 25" },
    { date: "27/06/2025", monthNum: 6, ticker: "VCG", broker: "VPS", type: "Tiền mặt", rate: "8.0%", shares: 200, netCash: 152e3, stockReceived: 0, note: "" },
    { date: "23/05/2025", monthNum: 5, ticker: "VPB", broker: "VPS", type: "Tiền mặt", rate: "5.0%", shares: 1150, netCash: 546250, stockReceived: 0, note: "" },
    { date: "23/05/2025", monthNum: 5, ticker: "TPB", broker: "VPS", type: "Tiền mặt", rate: "10.0%", shares: 100, netCash: 95e3, stockReceived: 0, note: "" },
    { date: "23/05/2025", monthNum: 5, ticker: "VNM", broker: "TCBS", type: "Tiền mặt", rate: "20.0%", shares: 100, netCash: 19e4, stockReceived: 0, note: "" },
    { date: "28/02/2025", monthNum: 2, ticker: "VNM", broker: "TCBS", type: "Tiền mặt", rate: "5.0%", shares: 100, netCash: 47500, stockReceived: 0, note: "" },
    { date: "11/11/2024", monthNum: 11, ticker: "BSR", broker: "VPS", type: "Tiền mặt", rate: "7.0%", shares: 200, netCash: 133e3, stockReceived: 0, note: "" }
  ]
};
const SCREENED_DIVIDEND_CORE = [
  { ticker: "IDC", rank: "A+ | Core", score: 91, price: 33900, yieldPct: "9.4%", div5y: 3e3, payouts: 2, monthsText: "Tháng 7,8 - 12,1", roe: "34,7%", pe: "6,5x", owned: false, priority: true },
  { ticker: "NTP", rank: "A+ | Core", score: 91, price: 51500, yieldPct: "5.7%", div5y: 3e3, payouts: 2, monthsText: "Tháng 1, 5", roe: "29,3%", pe: "9,0x", owned: false, priority: true },
  { ticker: "KSV", rank: "A+ | Core", score: 90, price: 11e4, yieldPct: "6.3%", div5y: 4050, payouts: 1, monthsText: "Tháng 7", roe: "66,3%", pe: "9,5x", owned: false, priority: true },
  { ticker: "TLG", rank: "A+ | Core", score: 89, price: 54e3, yieldPct: "7.5%", div5y: 3500, payouts: 2, monthsText: "Tháng 6 - 12", roe: "18,3%", pe: "11,3x", owned: false, priority: true },
  { ticker: "DCM", rank: "A+ | Core", score: 87, price: 32800, yieldPct: "6.5%", div5y: 2e3, payouts: 1, monthsText: "Tháng 6", roe: "24,1%", pe: "6,6x", owned: false, priority: true },
  { ticker: "VNM", rank: "A+ | Core", score: 87, price: 58300, yieldPct: "7.3%", div5y: 4350, payouts: 4, monthsText: "Tháng 9 - 12 - 5 -10", roe: "34,5%", pe: "10,9x", owned: true, priority: true },
  { ticker: "QNS", rank: "A | Core", score: 84, price: 53e3, yieldPct: "9.3%", div5y: 4e3, payouts: 3, monthsText: "Tháng 8 - 1 - 4", roe: "18,8%", pe: "9,9x", owned: true, priority: false },
  { ticker: "VGC", rank: "A | Core", score: 80, price: 44300, yieldPct: "5.6%", div5y: 2200, payouts: 1, monthsText: "Tháng 7 hoặc 11", roe: "16,3%", pe: "14,0x", owned: false, priority: false },
  { ticker: "BMP", rank: "A | Core", score: 78, price: 142400, yieldPct: "9%", div5y: 14860, payouts: 2, monthsText: "Tháng 5 + 11", roe: "45,4%", pe: "9,1x", owned: false, priority: false },
  { ticker: "DPM", rank: "A | Core", score: 76, price: 21500, yieldPct: "7.2%", div5y: 1500, payouts: 1, monthsText: "Tháng 8", roe: "15,5%", pe: "8,3x", owned: true, priority: false }
];
const DIVIDEND_12MONTH_CALENDAR = [
  { monthNum: 1, month: "Tháng 1", owned: [], suggested: ["QNS (Đợt 2)", "NTP (Đợt 2)", "IDC (Đợt 2)"], tip: "Khoảng trống lịch sử — QNS/NTP/IDC lấp dòng tiền Tết" },
  { monthNum: 2, month: "Tháng 2", owned: ["VNM (28/02/2025)"], suggested: [], tip: "VNM trả tiền mặt đầu xuân (5%)" },
  { monthNum: 3, month: "Tháng 3", owned: ["HDG (25/03/2026)"], suggested: ["Lãi Tiết Kiệm / TP VHM"], tip: "Mùa ĐHCĐ — dùng lãi tiết kiệm 200tr bù đắp" },
  { monthNum: 4, month: "Tháng 4", owned: [], suggested: ["QNS (Đợt 3 — Yield 9.3%)"], tip: "Khoảng trống Q2 — QNS trả tiền mặt đều đặn" },
  { monthNum: 5, month: "Tháng 5", owned: ["VPB (5%)", "VNM (20%)", "TPB (10%)"], suggested: ["NTP (Đợt 1)", "BMP (Đợt 1)"], tip: "Cao điểm mùa 1 — đã nhận >1.14tr tiền mặt" },
  { monthNum: 6, month: "Tháng 6", owned: ["HPG (5%+10%CP)", "VCG (8%)", "TCB (7%)", "PAN"], suggested: ["TLG (Đợt 1)", "DCM"], tip: "Dòng tiền kép cả tiền mặt lẫn cổ phiếu thưởng" },
  { monthNum: 7, month: "Tháng 7", owned: ["VNM (18.5%)", "MBB (10%)", "HPG (+344cp)"], suggested: ["IDC (Đợt 1)", "KSV"], tip: "Nhóm Ngân hàng & Tiêu dùng trả mạnh T7" },
  { monthNum: 8, month: "Tháng 8", owned: ["SAB (30%)", "PLX (12%)", "VCG (8%+8%CP)", "MBB (+60cp)"], suggested: ["QNS (Đợt 1)"], tip: "Tháng bội thu nhất năm (>1.67tr tiền mặt + CP)" },
  { monthNum: 9, month: "Tháng 9", owned: ["DPM (15% x2 năm)", "VPB (+182cp)"], suggested: [], tip: "DPM trả tiền mặt cực đều vào tháng 9 hàng năm" },
  { monthNum: 10, month: "Tháng 10", owned: ["VNM (25%+3.5%)", "TPB (5%+15%CP)", "TCB (+50cp)"], suggested: [], tip: "Dòng tiền ổn định đầu Q4" },
  { monthNum: 11, month: "Tháng 11", owned: ["SAB (20%)", "BSR (7%)"], suggested: ["BMP (Đợt 2)", "VGC"], tip: "SAB tạm ứng cổ tức 20% cuối năm" },
  { monthNum: 12, month: "Tháng 12", owned: ["VNM (Tạm ứng)"], suggested: ["TLG (Đợt 2)", "IDC (Đợt 2)"], tip: "TLG & IDC giúp khóa sổ dòng tiền tháng 12" }
];
let memoryStore = null;
let storageMode = "local";
function canUseLocalStorage() {
  try {
    const k = "__devic_ls_test__";
    window.localStorage.setItem(k, "1");
    window.localStorage.removeItem(k);
    return true;
  } catch (e) {
    return false;
  }
}
function normalizeLoaded(parsed) {
  parsed.priceEngine = { ...DEFAULT_PRICE_ENGINE, ...parsed.priceEngine || {} };
  parsed.ai = { model: "gemini-3-flash-preview", key: "", backupToSheet: true, ...parsed.ai || {} };
  if (parsed.ai.backupToSheet === void 0) parsed.ai.backupToSheet = true;
  parsed.sync = { url: "", token: "", auto: true, ...parsed.sync || {} };
  parsed.meta = parsed.meta || { updatedAt: 0 };
  parsed.realizedStats = parsed.realizedStats || { ...DEFAULT_DATA.realizedStats };
  parsed.tradeLog = Array.isArray(parsed.tradeLog) ? parsed.tradeLog : [];
  parsed.dividends = Array.isArray(parsed.dividends) ? parsed.dividends : [];
  parsed.profile = parsed.profile || {};
  if (!Array.isArray(parsed.screenedCore)) parsed.screenedCore = null;
  parsed.coreSheetUrl = parsed.coreSheetUrl || "";
  parsed.openPositions = (parsed.openPositions || []).map((p) => ({
    ...p,
    refPrice: p.refPrice || p.marketPrice,
    priceSource: p.priceSource || "Tham chiếu"
  }));
  return parsed;
}
function loadData() {
  const fresh = () => JSON.parse(JSON.stringify(DEFAULT_DATA));
  if (!canUseLocalStorage()) {
    storageMode = "memory";
    if (memoryStore && Array.isArray(memoryStore.monthlyAssets) && Array.isArray(memoryStore.openPositions)) {
      return normalizeLoaded(memoryStore);
    }
    console.info("localStorage unavailable — using in-memory session data (defaults).");
    memoryStore = fresh();
    return memoryStore;
  }
  storageMode = "local";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.monthlyAssets) && Array.isArray(parsed.openPositions)) {
          return normalizeLoaded(parsed);
        }
        localStorage.removeItem(STORAGE_KEY);
        console.info("Cleared outdated localStorage payload; loading defaults.");
      } catch (parseErr) {
        try {
          localStorage.removeItem(STORAGE_KEY);
        } catch (_) {
        }
        console.info("Cleared unreadable localStorage payload; loading defaults.");
      }
    }
  } catch (e) {
    storageMode = "memory";
    console.info("localStorage read failed — using in-memory session data.", e && e.name);
    memoryStore = fresh();
    return memoryStore;
  }
  return fresh();
}
function saveData(skipSync) {
  const now = Date.now();
  appData.meta = appData.meta || { updatedAt: 0, revision: 1, baseRevision: 1 };
  if (!skipSync) {
    appData.meta.updatedAt = now;
    appData.meta.revision = (appData.meta.revision || 1) + 1;
  }
  appData = normalizeLoaded(ensureRecordIds(appData, now));
  mirrorStateToLocalStorage(appData, aiChatHistory);
  if (typeof persistOfflineState === "function") {
    void persistOfflineState(appData, aiChatHistory);
  }
  if (storageMode === "memory" || !canUseLocalStorage()) {
    memoryStore = appData;
  }
  if (!skipSync && syncEngine) {
    void syncEngine.enqueuePush(appData);
  }
}
let appData = normalizeLoaded(JSON.parse(JSON.stringify(DEFAULT_DATA)));
let charts = {};
let autoRefreshTimerId = null;
let isFetchingPrices = false;
let isAiChatLoading = false;
let aiChatHistory = [
  {
    role: "assistant",
    text: "Chào bạn! Mình đã nắm toàn bộ dữ liệu **Tháp tài sản 4 tầng**, **11 mã cổ phiếu đang giữ** (`SAB`, `HPG`, `VPB`, `MBB`, `VCG`, `VNM`, `DPM`, `PLX`, `TPB`, `TCB`, `IDI`), **36 đợt cổ tức** và **bộ lọc A+/A Core** (`QNS`, `IDC`, `TLG`, `NTP`...).\n\nBạn đang có khoản tiền bao nhiêu chuẩn bị đầu tư, hoặc muốn phân tích mã nào? Hãy nhắn mình nhé!"
  }
];
function formatVND(val) {
  const num = Math.round(Number(val) || 0);
  return num.toLocaleString("vi-VN") + " ₫";
}
function formatShortVND(val) {
  const num = Number(val) || 0;
  if (Math.abs(num) >= 1e9) return (num / 1e9).toFixed(2) + " tỷ";
  if (Math.abs(num) >= 1e6) return (num / 1e6).toFixed(1) + " tr";
  if (Math.abs(num) >= 1e3) return (num / 1e3).toFixed(0) + "k";
  return num.toLocaleString("vi-VN") + " ₫";
}
function showToast(message, type = "success") {
  const container = document.getElementById("toast-container");
  if (!container) return;
  const toast = document.createElement("div");
  const bgClass = type === "error" ? "bg-rose-600 text-white" : type === "info" ? "bg-slate-800 text-white" : "bg-emerald-600 text-white";
  toast.className = `${bgClass} px-4 py-3 rounded-xl shadow-lg text-xs sm:text-sm font-medium flex items-center justify-between gap-3 pointer-events-auto transition-all duration-300`;
  toast.innerHTML = `<span>${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = "0";
    setTimeout(() => toast.remove(), 300);
  }, 3200);
}
window.switchTab = function switchTab2(tabId) {
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.add("hidden"));
  const target = document.getElementById("tab-" + tabId);
  if (target) target.classList.remove("hidden");
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    const isActive = btn.getAttribute("data-tab") === tabId;
    if (isActive) {
      btn.classList.add("active", "bg-emerald-600", "text-white", "shadow-sm");
      btn.classList.remove("text-slate-600", "dark:text-slate-300", "hover:bg-slate-100", "dark:hover:bg-slate-800");
    } else {
      btn.classList.remove("active", "bg-emerald-600", "text-white", "shadow-sm");
      btn.classList.add("text-slate-600", "dark:text-slate-300", "hover:bg-slate-100", "dark:hover:bg-slate-800");
    }
  });
  if (tabId === "pyramid") {
    renderPyramidSection();
    renderNetWorthTrendChart();
  } else if (tabId === "stocks") {
    renderStocksSection();
  } else if (tabId === "other-assets") {
    renderDividendsSection();
  } else if (tabId === "advisor") {
    updateAdvisorHealthScore();
    updateRebalanceSimulator();
    renderAiChatMessages();
  }
  safeCreateIcons();
};
window.toggleTheme = function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.classList.toggle("dark");
  const icon = document.getElementById("theme-icon");
  if (icon) {
    icon.setAttribute("data-lucide", isDark ? "sun" : "moon");
    safeCreateIcons();
  }
  renderNetWorthTrendChart();
  renderStocksSection();
  renderDividendsSection();
};
function getCurrentSnapshot() {
  return appData.monthlyAssets.find((m) => m.id === appData.selectedMonthId) || appData.monthlyAssets[appData.monthlyAssets.length - 1];
}
function calculatePyramidMetrics(snap) {
  const tier1 = (snap.cash || 0) + (snap.gold || 0) + (snap.insurance || 0);
  const tier2 = (snap.savings || 0) + (snap.bonds || 0);
  const tier3 = (snap.stocks || 0) + (snap.fundTcbs || 0) + (snap.fundTopi || 0);
  const tier4 = snap.crypto || 0;
  const total = tier1 + tier2 + tier3 + tier4;
  const pct1 = total > 0 ? tier1 / total * 100 : 0;
  const pct2 = total > 0 ? tier2 / total * 100 : 0;
  const pct3 = total > 0 ? tier3 / total * 100 : 0;
  const pct4 = total > 0 ? tier4 / total * 100 : 0;
  return { tier1, tier2, tier3, tier4, total, pct1, pct2, pct3, pct4 };
}
function initMonthSelector() {
  const sel = document.getElementById("month-selector");
  if (!sel) return;
  sel.innerHTML = appData.monthlyAssets.map(
    (m) => `<option value="${m.id}" ${m.id === appData.selectedMonthId ? "selected" : ""}>${m.label}</option>`
  ).join("");
}
window.onMonthChange = function onMonthChange(monthId) {
  appData.selectedMonthId = monthId;
  saveData();
  renderPyramidSection();
  updateAdvisorHealthScore();
  updateRebalanceSimulator();
};
function renderPyramidSection() {
  const snap = getCurrentSnapshot();
  const m = calculatePyramidMetrics(snap);
  const baseSnap = appData.monthlyAssets[0];
  const baseTotal = calculatePyramidMetrics(baseSnap).total;
  const growthPct = baseTotal > 0 ? ((m.total - baseTotal) / baseTotal * 100).toFixed(1) : "0.0";
  document.getElementById("header-month-label").textContent = snap.label;
  document.getElementById("header-networth").textContent = formatVND(m.total);
  document.getElementById("period-note-banner").textContent = "Ghi chú kỳ: " + (snap.note || "Chưa có ghi chú");
  document.getElementById("kpi-total-networth").textContent = formatVND(m.total);
  document.getElementById("kpi-networth-growth").innerHTML = `<span>So với ${baseSnap.label}: <strong>${Number(growthPct) >= 0 ? "+" : ""}${growthPct}%</strong> (${formatShortVND(m.total - baseTotal)})</span>`;
  document.getElementById("kpi-tier1-val").textContent = formatVND(m.tier1);
  document.getElementById("kpi-tier1-pct").textContent = `Chiếm ${m.pct1.toFixed(1)}% tổng tài sản (Chuẩn: 30–40%)`;
  const tier23 = m.tier2 + m.tier3;
  const pct23 = m.pct2 + m.pct3;
  document.getElementById("kpi-tier23-val").textContent = formatVND(tier23);
  document.getElementById("kpi-tier23-pct").textContent = `Chiếm ${pct23.toFixed(1)}% tổng tài sản (Chuẩn: 50–60%)`;
  document.getElementById("kpi-tier4-val").textContent = formatVND(m.tier4);
  document.getElementById("kpi-tier4-pct").textContent = `Chiếm ${m.pct4.toFixed(1)}% tổng tài sản (Ngưỡng an toàn <10%)`;
  const tiers = [
    {
      name: "Tầng 4: Tài Sản Rủi Ro (Crypto)",
      sub: "Chuẩn < 10%",
      val: m.tier4,
      pct: m.pct4,
      widthClass: "w-1/2 sm:w-5/12",
      bgClass: "from-rose-500 to-rose-600 text-white"
    },
    {
      name: "Tầng 3: Tăng Trưởng (Cổ Phiếu & CCQ)",
      sub: "Chuẩn 25–35%",
      val: m.tier3,
      pct: m.pct3,
      widthClass: "w-8/12 sm:w-7/12",
      bgClass: "from-emerald-500 to-emerald-600 text-white"
    },
    {
      name: "Tầng 2: Tạo Thu Nhập (Tiết Kiệm & Trái Phiếu)",
      sub: "Chuẩn 20–30%",
      val: m.tier2,
      pct: m.pct2,
      widthClass: "w-10/12 sm:w-9/12",
      bgClass: "from-amber-500 to-amber-600 text-white"
    },
    {
      name: "Tầng 1: Phòng Thủ (Tiền Mặt, Vàng, Bảo Hiểm)",
      sub: "Chuẩn 30–40%",
      val: m.tier1,
      pct: m.pct1,
      widthClass: "w-full",
      bgClass: "from-blue-600 to-blue-700 text-white"
    }
  ];
  document.getElementById("visual-pyramid-container").innerHTML = tiers.map((t) => `
        <div class="pyramid-layer ${t.widthClass} rounded-2xl bg-gradient-to-r ${t.bgClass} p-3.5 shadow-sm text-center">
          <div class="text-xs sm:text-sm font-bold leading-tight">${t.name}</div>
          <div class="num text-sm sm:text-base font-extrabold mt-0.5">${formatVND(t.val)} <span class="text-xs font-semibold opacity-90">(${t.pct.toFixed(1)}%)</span></div>
          <div class="text-[11px] opacity-80 mt-0.5">${t.sub}</div>
        </div>
      `).join("");
  const items = [
    { tier: "Tầng 1", dot: "bg-blue-600", label: "Tiền mặt thanh khoản", val: snap.cash },
    { tier: "Tầng 1", dot: "bg-blue-600", label: "Vàng (SJC & Nhẫn)", val: snap.gold },
    { tier: "Tầng 1", dot: "bg-blue-600", label: "Bảo hiểm nhân thọ / sức khỏe", val: snap.insurance },
    { tier: "Tầng 2", dot: "bg-amber-500", label: "Tiền gửi tiết kiệm ngân hàng", val: snap.savings },
    { tier: "Tầng 2", dot: "bg-amber-500", label: "Trái phiếu doanh nghiệp (VHM)", val: snap.bonds },
    { tier: "Tầng 3", dot: "bg-emerald-500", label: "Cổ phiếu niêm yết (TCBS & VPS)", val: snap.stocks },
    { tier: "Tầng 3", dot: "bg-emerald-500", label: "Chứng chỉ quỹ TCBS", val: snap.fundTcbs },
    { tier: "Tầng 3", dot: "bg-emerald-500", label: "Chứng chỉ quỹ Topi", val: snap.fundTopi },
    { tier: "Tầng 4", dot: "bg-rose-500", label: "Tài sản số (Crypto)", val: snap.crypto }
  ];
  document.getElementById("asset-breakdown-tbody").innerHTML = items.map((it) => {
    const pct = m.total > 0 ? (it.val / m.total * 100).toFixed(1) : "0.0";
    return `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
            <td class="py-2.5 px-2">
              <div class="flex items-center gap-2">
                <span class="w-2 h-2 rounded-full ${it.dot} shrink-0"></span>
                <div>
                  <div class="font-semibold text-slate-800 dark:text-slate-100">${it.label}</div>
                  <div class="text-[11px] text-slate-400">${it.tier}</div>
                </div>
              </div>
            </td>
            <td class="num py-2.5 px-2 text-right font-semibold">${formatVND(it.val)}</td>
            <td class="num py-2.5 px-2 text-right text-slate-500 dark:text-slate-400">${pct}%</td>
          </tr>
        `;
  }).join("");
}
function renderNetWorthTrendChart() {
  const ctx = document.getElementById("networth-trend-chart");
  if (!ctx) return;
  if (charts.networthTrend) charts.networthTrend.destroy();
  const isDark = document.documentElement.classList.contains("dark");
  const gridColor = isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(148, 163, 184, 0.2)";
  const textColor = isDark ? "#94a3b8" : "#64748b";
  const labels = appData.monthlyAssets.map((m) => m.label.replace(" (Hiện tại)", ""));
  const t1Data = appData.monthlyAssets.map((m) => ((m.cash + m.gold + m.insurance) / 1e6).toFixed(1));
  const t2Data = appData.monthlyAssets.map((m) => ((m.savings + m.bonds) / 1e6).toFixed(1));
  const t3Data = appData.monthlyAssets.map((m) => ((m.stocks + m.fundTcbs + m.fundTopi) / 1e6).toFixed(1));
  const t4Data = appData.monthlyAssets.map((m) => (m.crypto / 1e6).toFixed(1));
  charts.networthTrend = new Chart(ctx, {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Tầng 1: Phòng thủ (tr)", data: t1Data, backgroundColor: "#2563eb", borderRadius: 4 },
        { label: "Tầng 2: Thu nhập (tr)", data: t2Data, backgroundColor: "#f59e0b", borderRadius: 4 },
        { label: "Tầng 3: Tăng trưởng (tr)", data: t3Data, backgroundColor: "#10b981", borderRadius: 4 },
        { label: "Tầng 4: Crypto (tr)", data: t4Data, backgroundColor: "#f43f5e", borderRadius: 4 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { stacked: true, grid: { display: false }, ticks: { color: textColor, font: { size: 11 } } },
        y: { stacked: true, grid: { color: gridColor }, ticks: { color: textColor, font: { size: 11 }, callback: (v) => v + " tr" } }
      },
      plugins: {
        legend: { labels: { color: textColor, boxWidth: 12, font: { size: 11 } } },
        tooltip: {
          callbacks: {
            label: (ctx2) => `${ctx2.dataset.label}: ${ctx2.parsed.y} triệu ₫`
          }
        }
      }
    }
  });
}
window.openEditSnapshotModal = function openEditSnapshotModal2() {
  const snap = getCurrentSnapshot();
  document.getElementById("modal-month-title").textContent = snap.label;
  document.getElementById("inp-cash").value = snap.cash || 0;
  document.getElementById("inp-gold").value = snap.gold || 0;
  document.getElementById("inp-insurance").value = snap.insurance || 0;
  document.getElementById("inp-savings").value = snap.savings || 0;
  document.getElementById("inp-bonds").value = snap.bonds || 0;
  document.getElementById("inp-stocks").value = snap.stocks || 0;
  document.getElementById("inp-fund-tcbs").value = snap.fundTcbs || 0;
  document.getElementById("inp-fund-topi").value = snap.fundTopi || 0;
  document.getElementById("inp-crypto").value = snap.crypto || 0;
  document.getElementById("inp-note").value = snap.note || "";
  document.getElementById("edit-snapshot-modal").classList.remove("hidden");
};
window.closeEditSnapshotModal = function closeEditSnapshotModal2() {
  document.getElementById("edit-snapshot-modal").classList.add("hidden");
};
window.saveSnapshotEdits = function saveSnapshotEdits(e) {
  e.preventDefault();
  const snap = getCurrentSnapshot();
  snap.cash = numVal("inp-cash");
  snap.gold = numVal("inp-gold");
  snap.insurance = numVal("inp-insurance");
  snap.savings = numVal("inp-savings");
  snap.bonds = numVal("inp-bonds");
  snap.stocks = numVal("inp-stocks");
  snap.fundTcbs = numVal("inp-fund-tcbs");
  snap.fundTopi = numVal("inp-fund-topi");
  snap.crypto = numVal("inp-crypto");
  snap.note = document.getElementById("inp-note").value || "";
  saveData();
  closeEditSnapshotModal();
  renderPyramidSection();
  renderNetWorthTrendChart();
  updateAdvisorHealthScore();
  showToast("Đã cập nhật số dư tài sản kỳ " + snap.label);
};
function syncPriceConfigToUI() {
  const cfg = appData.priceEngine || DEFAULT_PRICE_ENGINE;
  const elApi = document.getElementById("cfg-enable-api");
  const elProxy = document.getElementById("cfg-cors-proxy");
  const elFeed = document.getElementById("cfg-enable-feed");
  const elFeedUrl = document.getElementById("cfg-feed-url");
  const elInterval = document.getElementById("cfg-refresh-interval");
  const elLastUpd = document.getElementById("price-last-updated");
  if (elApi) elApi.checked = !!cfg.enableApi;
  if (elProxy) elProxy.value = cfg.corsProxy || "";
  if (elFeed) elFeed.checked = !!cfg.enableFeed;
  if (elFeedUrl) elFeedUrl.value = cfg.feedUrl || "";
  if (elInterval) elInterval.value = String(cfg.refreshIntervalMs || 0);
  if (elLastUpd) elLastUpd.textContent = cfg.lastUpdated || "Chưa đồng bộ";
  updatePriceStatusBadge(cfg.status || "idle", cfg.statusMessage || "Sẵn sàng");
}
function updatePriceStatusBadge(status, text) {
  const dot = document.getElementById("price-engine-dot");
  const headerDot = document.getElementById("header-price-status-dot");
  const lbl = document.getElementById("price-engine-status-text");
  const colorMap = {
    loading: "bg-amber-500 animate-ping",
    success: "bg-emerald-500",
    warn: "bg-amber-500",
    error: "bg-rose-500",
    idle: "bg-slate-400"
  };
  const cls = colorMap[status] || colorMap.idle;
  if (dot) dot.className = `w-2 h-2 rounded-full ${cls}`;
  if (headerDot) headerDot.className = `w-2 h-2 rounded-full ${cls}`;
  if (lbl) lbl.textContent = text;
}
window.toggleAutoPricePanel = function toggleAutoPricePanel() {
  const panel = document.getElementById("auto-price-panel");
  if (panel) panel.classList.toggle("hidden");
};
window.savePriceConfigFromUI = function savePriceConfigFromUI() {
  appData.priceEngine.enableApi = !!document.getElementById("cfg-enable-api")?.checked;
  appData.priceEngine.corsProxy = (document.getElementById("cfg-cors-proxy")?.value || "").trim();
  appData.priceEngine.enableFeed = !!document.getElementById("cfg-enable-feed")?.checked;
  appData.priceEngine.feedUrl = (document.getElementById("cfg-feed-url")?.value || "").trim();
  saveData();
};
window.updateAutoRefreshSchedule = function updateAutoRefreshSchedule() {
  const ms = parseInt(document.getElementById("cfg-refresh-interval")?.value || "0", 10) || 0;
  appData.priceEngine.refreshIntervalMs = ms;
  saveData();
  if (autoRefreshTimerId) {
    clearInterval(autoRefreshTimerId);
    autoRefreshTimerId = null;
  }
  if (ms > 0) {
    autoRefreshTimerId = setInterval(() => window.fetchAutoStockPrices(true), ms);
    showToast(`Đã bật tự động cập nhật giá mỗi ${ms / 6e4} phút.`, "info");
  }
};
function normalizeVNStockPrice(rawPrice) {
  const num = Number(String(rawPrice).replace(/,/g, "").trim());
  if (!Number.isFinite(num) || num <= 0) return null;
  return num < 1e3 ? Math.round(num * 1e3) : Math.round(num);
}
function parseBatchPriceText(text) {
  const map = {};
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const clean = line.trim();
    if (!clean) continue;
    const parts = clean.split(/[\s,;\t|:]+/).filter(Boolean);
    if (parts.length >= 2) {
      const ticker = parts[0].toUpperCase().replace(/[^A-Z0-9]/g, "");
      const price = normalizeVNStockPrice(parts[1]);
      if (ticker && price) map[ticker] = price;
    }
  }
  return map;
}
window.applyQuickPastePrices = function applyQuickPastePrices() {
  const raw = document.getElementById("quick-paste-input")?.value || "";
  const parsed = parseBatchPriceText(raw);
  const tickers = Object.keys(parsed);
  if (tickers.length === 0) {
    showToast("Không nhận diện được cặp Mã CP + Giá hợp lệ!", "error");
    return;
  }
  let updatedCount = 0;
  appData.openPositions.forEach((p) => {
    if (parsed[p.ticker]) {
      p.marketPrice = parsed[p.ticker];
      p.priceSource = "Dán nhanh";
      updatedCount++;
    }
  });
  const nowStr = (/* @__PURE__ */ new Date()).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  appData.priceEngine.lastUpdated = nowStr;
  appData.priceEngine.status = "success";
  appData.priceEngine.statusMessage = `Đã dán ${updatedCount} mã`;
  saveData();
  syncPriceConfigToUI();
  renderStocksSection();
  showToast(`Đã cập nhật giá cho ${updatedCount} mã cổ phiếu!`);
};
async function fetchFromCustomFeed(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Feed HTTP " + res.status);
  const txt = await res.text();
  try {
    const json = JSON.parse(txt);
    const map = {};
    if (Array.isArray(json)) {
      json.forEach((row) => {
        const t = String(row.ticker || row.symbol || row.code || "").toUpperCase();
        const p = normalizeVNStockPrice(row.price || row.close || row.last);
        if (t && p) map[t] = p;
      });
    } else if (json && typeof json === "object") {
      Object.entries(json).forEach(([k, v]) => {
        const p = normalizeVNStockPrice(v);
        if (p) map[k.toUpperCase()] = p;
      });
    }
    return map;
  } catch (_) {
    return parseBatchPriceText(txt);
  }
}
async function fetchFromDnseApi(tickers, corsProxy) {
  const targetUrl = `https://api.dnse.com.vn/price-api/v2/stock-prices?symbols=${tickers.join(",")}`;
  const fetchUrl = corsProxy ? `${corsProxy}${encodeURIComponent(targetUrl)}` : targetUrl;
  const res = await fetch(fetchUrl);
  if (!res.ok) throw new Error("DNSE HTTP " + res.status);
  const data = await res.json();
  const map = {};
  const list = Array.isArray(data) ? data : data.data || data.stocks || [];
  list.forEach((item) => {
    const sym = String(item.symbol || item.code || "").toUpperCase();
    const price = normalizeVNStockPrice(item.lastPrice || item.matchPrice || item.closePrice || item.price);
    if (sym && price) map[sym] = price;
  });
  return map;
}
window.fetchAutoStockPrices = async function fetchAutoStockPrices(silent = false) {
  if (isFetchingPrices) return;
  isFetchingPrices = true;
  const spin1 = document.getElementById("header-price-spin-icon");
  const spin2 = document.getElementById("main-price-spin-icon");
  if (spin1) spin1.classList.add("animate-spin");
  if (spin2) spin2.classList.add("animate-spin");
  updatePriceStatusBadge("loading", "Đang đồng bộ giá...");
  const cfg = appData.priceEngine || DEFAULT_PRICE_ENGINE;
  const tickers = appData.openPositions.map((p) => p.ticker);
  let priceMap = {};
  let sourceLabel = "";
  try {
    if (cfg.enableFeed && cfg.feedUrl) {
      priceMap = await fetchFromCustomFeed(cfg.feedUrl);
      sourceLabel = "Sheet/Feed";
    }
    if (Object.keys(priceMap).length === 0 && cfg.enableApi) {
      priceMap = await fetchFromDnseApi(tickers, cfg.corsProxy);
      sourceLabel = "API";
    }
    let updated = 0;
    appData.openPositions.forEach((p) => {
      if (priceMap[p.ticker]) {
        p.marketPrice = priceMap[p.ticker];
        p.priceSource = sourceLabel || "API";
        updated++;
      }
    });
    if (updated > 0) {
      const nowStr = (/* @__PURE__ */ new Date()).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      appData.priceEngine.lastUpdated = nowStr;
      appData.priceEngine.status = "success";
      appData.priceEngine.statusMessage = `Đã cập nhật ${updated}/${tickers.length} mã`;
      saveData();
      syncPriceConfigToUI();
      renderStocksSection();
      if (!silent) showToast(`Đã cập nhật giá thị trường cho ${updated} mã cổ phiếu!`);
    } else {
      throw new Error("Không lấy được dữ liệu giá mới");
    }
  } catch (err) {
    appData.priceEngine.status = "warn";
    appData.priceEngine.statusMessage = "Bị chặn CORS / Dùng Sheet hoặc Dán nhanh";
    saveData();
    syncPriceConfigToUI();
    if (!silent) {
      showToast('Trình duyệt chặn CORS API sàn. Hãy bật Google Sheets CSV hoặc dùng Dán nhanh trong "Nguồn giá & Dán nhanh".', "error");
    }
  } finally {
    isFetchingPrices = false;
    if (spin1) spin1.classList.remove("animate-spin");
    if (spin2) spin2.classList.remove("animate-spin");
  }
};
window.updateMarketPrice = function updateMarketPrice(ticker, newVal) {
  const price = normalizeVNStockPrice(newVal);
  if (!price) return;
  const pos = appData.openPositions.find((p) => p.ticker === ticker);
  if (pos) {
    pos.marketPrice = price;
    pos.priceSource = "Thủ công";
    saveData();
    renderStocksSection();
  }
};
window.resetMarketPrices = function resetMarketPrices() {
  appData.openPositions.forEach((p) => {
    p.marketPrice = p.refPrice || p.avgCost;
    p.priceSource = "Tham chiếu";
  });
  appData.priceEngine.status = "idle";
  appData.priceEngine.statusMessage = "Đã khôi phục giá tham chiếu";
  saveData();
  syncPriceConfigToUI();
  renderStocksSection();
  showToast("Đã khôi phục toàn bộ về giá tham chiếu ban đầu!", "info");
};
function renderStocksSection() {
  let totalCost = 0;
  let totalMarketVal = 0;
  const sectorTotals = {};
  appData.openPositions.forEach((p) => {
    const totalQty = p.qty + (p.divQty || 0);
    const cost = p.qty * p.avgCost;
    const mktVal = totalQty * p.marketPrice;
    totalCost += cost;
    totalMarketVal += mktVal;
    sectorTotals[p.sector] = (sectorTotals[p.sector] || 0) + mktVal;
  });
  const unrealizedPnl = totalMarketVal - totalCost;
  const unrealizedPct = totalCost > 0 ? (unrealizedPnl / totalCost * 100).toFixed(2) : "0.00";
  document.getElementById("kpi-stock-cost").textContent = formatVND(totalCost);
  const unrealEl = document.getElementById("kpi-stock-unrealized");
  unrealEl.innerHTML = `Thị trường: <strong>${formatVND(totalMarketVal)}</strong> (<span class="${unrealizedPnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"} font-bold">${unrealizedPnl >= 0 ? "+" : ""}${unrealizedPct}%</span>)`;
  const tbody = document.getElementById("open-positions-tbody");
  if (tbody) {
    tbody.innerHTML = appData.openPositions.map((p) => {
      const totalQty = p.qty + (p.divQty || 0);
      const cost = p.qty * p.avgCost;
      const mktVal = totalQty * p.marketPrice;
      const pnl = mktVal - cost;
      const pnlPct = cost > 0 ? (pnl / cost * 100).toFixed(1) : "0.0";
      const pnlClass = pnl >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400";
      return `
            <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
              <td class="py-3 px-2.5 font-extrabold text-slate-900 dark:text-white">${p.ticker}</td>
              <td class="py-3 px-2.5">
                <div class="font-medium text-slate-700 dark:text-slate-200">${p.sector}</div>
                <div class="text-[11px] text-slate-400">${p.broker}</div>
              </td>
              <td class="num py-3 px-2.5 text-right">
                <div class="font-bold">${totalQty.toLocaleString("vi-VN")}</div>
                ${p.divQty > 0 ? `<div class="text-[10px] text-emerald-600 dark:text-emerald-400">+${p.divQty} CP cổ tức</div>` : ""}
              </td>
              <td class="num py-3 px-2.5 text-right text-slate-600 dark:text-slate-300">${p.avgCost.toLocaleString("vi-VN")}</td>
              <td class="num py-3 px-2.5 text-right font-semibold">${formatShortVND(cost)}</td>
              <td class="py-3 px-2.5 text-right">
                <input type="number" value="${p.marketPrice}" step="50" onchange="updateMarketPrice('${p.ticker}', this.value)" class="num w-24 text-right px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500" />
              </td>
              <td class="py-3 px-2.5">
                <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">${p.priceSource || "Tham chiếu"}</span>
              </td>
              <td class="num py-3 px-2.5 text-right font-bold ${pnlClass}">
                <div>${pnl >= 0 ? "+" : ""}${formatShortVND(pnl)}</div>
                <div class="text-[11px]">${pnl >= 0 ? "+" : ""}${pnlPct}%</div>
              </td>
              <td class="py-3 px-2.5 text-xs text-slate-500 dark:text-slate-400 max-w-xs">${p.reason}</td>
            </tr>
          `;
    }).join("");
  }
  const sectorCtx = document.getElementById("stock-sector-chart");
  if (sectorCtx) {
    if (charts.stockSector) charts.stockSector.destroy();
    const isDark = document.documentElement.classList.contains("dark");
    const textColor = isDark ? "#94a3b8" : "#475569";
    charts.stockSector = new Chart(sectorCtx, {
      type: "doughnut",
      data: {
        labels: Object.keys(sectorTotals),
        datasets: [{
          data: Object.values(sectorTotals).map((v) => Math.round(v / 1e6)),
          backgroundColor: ["#10b981", "#2563eb", "#f59e0b", "#8b5cf6", "#f43f5e"],
          borderWidth: 0
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "62%",
        plugins: {
          legend: { position: "right", labels: { color: textColor, boxWidth: 12, font: { size: 11 } } },
          tooltip: { callbacks: { label: (c) => `${c.label}: ${c.parsed} triệu ₫` } }
        }
      }
    });
  }
  renderTradeLog();
}
window.handleAddTrade = function handleAddTrade(e) {
  e.preventDefault();
  const broker = document.getElementById("trade-broker").value;
  const type = document.getElementById("trade-type").value;
  const ticker = document.getElementById("trade-ticker").value.trim().toUpperCase();
  const rawDate = document.getElementById("trade-date").value;
  const price = Number(document.getElementById("trade-price").value);
  const qty = Number(document.getElementById("trade-qty").value);
  const reason = document.getElementById("trade-reason").value.trim() || "Giao dịch mới";
  if (!ticker || !price || !qty) return;
  const dateFormatted = rawDate ? rawDate.split("-").reverse().join("/") : (/* @__PURE__ */ new Date()).toLocaleDateString("vi-VN");
  const feeRate = broker === "VPS" ? 2e-3 : 3e-4;
  if (type === "BUY") {
    const effectiveCost = Math.round(price * (1 + feeRate));
    const existing = appData.openPositions.find((p) => p.ticker === ticker);
    if (existing) {
      const oldTotalCost = existing.qty * existing.avgCost;
      const newTotalQty = existing.qty + qty;
      existing.avgCost = Math.round((oldTotalCost + qty * effectiveCost) / newTotalQty);
      existing.qty = newTotalQty;
      existing.marketPrice = price;
    } else {
      appData.openPositions.unshift({
        ticker,
        broker,
        sector: "Khác / Mới",
        qty,
        divQty: 0,
        avgCost: effectiveCost,
        marketPrice: price,
        refPrice: price,
        priceSource: "Mới mua",
        reason
      });
    }
    appData.tradeLog.unshift({ date: dateFormatted, broker, ticker, qty, buyPrice: effectiveCost, sellPrice: 0, netPnl: 0, status: "OPEN", note: reason });
    showToast(`Đã ghi nhận lệnh MUA ${qty} ${ticker} @ ${price.toLocaleString("vi-VN")}đ`);
  } else {
    const existing = appData.openPositions.find((p) => p.ticker === ticker);
    const buyPrice = existing ? existing.avgCost : price;
    const gross = (price - buyPrice) * qty;
    const feesAndTax = price * qty * (feeRate + 1e-3);
    const netPnl = Math.round(gross - feesAndTax);
    if (existing) {
      existing.qty = Math.max(0, existing.qty - qty);
      if (existing.qty === 0 && (existing.divQty || 0) === 0) {
        appData.openPositions = appData.openPositions.filter((p) => p.ticker !== ticker);
      }
    }
    appData.realizedStats.netProfit += netPnl;
    appData.tradeLog.unshift({
      date: dateFormatted,
      broker,
      ticker,
      qty,
      buyPrice,
      sellPrice: price,
      netPnl,
      status: netPnl >= 0 ? "WIN" : "LOSS",
      note: reason
    });
    showToast(`Đã ghi nhận lệnh BÁN ${qty} ${ticker} (${netPnl >= 0 ? "+" : ""}${formatVND(netPnl)})`);
  }
  saveData();
  e.target.reset();
  renderStocksSection();
};
let divCalYear = null;
function divDateParts(s) {
  const str = String(s || "").trim(), my = /^(\d{1,2})\/(\d{4})$/.exec(str);
  if (my && +my[1] >= 1 && +my[1] <= 12) return { d: 1, m: +my[1], y: +my[2] };
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(str);
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3], t = new Date(y, mo - 1, d);
  return mo >= 1 && mo <= 12 && t.getFullYear() === y && t.getMonth() === mo - 1 && t.getDate() === d ? { d, m: mo, y } : null;
}
window.setDivCalYear = function(v) {
  divCalYear = Number(v) || null;
  renderDividendsSection();
};
function renderDividendsSection() {
  const filterType = document.getElementById("div-filter-type")?.value || "ALL";
  const totalCash = appData.dividends.reduce((s, d) => s + (d.netCash || 0), 0);
  const totalBonusShares = appData.dividends.reduce((s, d) => s + (d.stockReceived || 0), 0);
  const elTotalDiv = document.getElementById("kpi-total-dividends");
  if (elTotalDiv) elTotalDiv.textContent = formatVND(totalCash);
  const elSummaryBadge = document.getElementById("monthly-div-summary-badge");
  if (elSummaryBadge) elSummaryBadge.textContent = `Tổng tiền mặt: ${formatVND(totalCash)} • Cổ phiếu thưởng: ${totalBonusShares} cp`;
  const monthlyCash = Array(12).fill(0), monthlyStocks = Array(12).fill(0), monthlyCount = Array(12).fill(0);
  const monthlyTickers = Array.from({ length: 12 }, () => []);
  const byTickerCash = {};
  const calYears = [...new Set(appData.dividends.map((d) => (divDateParts(d.date) || {}).y).filter(Boolean))].sort((a, b) => a - b);
  if (!calYears.includes(divCalYear)) divCalYear = calYears.length ? calYears[calYears.length - 1] : null;
  let yearCash = 0, yearBonus = 0, noDate = 0;
  appData.dividends.forEach((d) => {
    if (d.netCash > 0) byTickerCash[d.ticker] = (byTickerCash[d.ticker] || 0) + d.netCash;
    const p = divDateParts(d.date);
    if (!p) {
      noDate++;
      return;
    }
    if (p.y !== divCalYear) return;
    const mIdx = (d.monthNum >= 1 && d.monthNum <= 12 ? d.monthNum : p.m) - 1;
    monthlyCash[mIdx] += d.netCash || 0;
    monthlyStocks[mIdx] += d.stockReceived || 0;
    monthlyCount[mIdx]++;
    if (d.ticker && !monthlyTickers[mIdx].includes(d.ticker)) monthlyTickers[mIdx].push(d.ticker);
    yearCash += d.netCash || 0;
    yearBonus += d.stockReceived || 0;
  });
  const ySel = document.getElementById("div-year-select");
  if (ySel) {
    ySel.innerHTML = calYears.length ? calYears.map((y) => `<option value="${y}">${y}</option>`).join("") : '<option value="">—</option>';
    ySel.value = divCalYear || "";
    ySel.disabled = !calYears.length;
  }
  const yNote = document.getElementById("div-year-note");
  if (yNote) {
    yNote.classList.toggle("hidden", !noDate);
    yNote.textContent = noDate ? `${noDate} đợt thiếu/sai ngày nên không xếp vào năm nào` : "";
  }
  const yCap = document.getElementById("div-chart-year");
  if (yCap) yCap.textContent = divCalYear ? "Năm " + divCalYear : "chưa có dữ liệu";
  if (elSummaryBadge) elSummaryBadge.textContent = divCalYear ? `Năm ${divCalYear}: Tiền mặt ${formatVND(yearCash)} • Cổ phiếu thưởng: ${yearBonus} cp` : "Chưa có cổ tức có ngày hợp lệ";
  const gridEl = document.getElementById("dividend-12month-grid");
  if (gridEl) {
    gridEl.innerHTML = DIVIDEND_12MONTH_CALENDAR.map((item, idx) => {
      const histCash = monthlyCash[idx];
      const histCp = monthlyStocks[idx];
      const isGap = histCash === 0 && histCp === 0;
      return `
            <div class="p-3.5 rounded-xl border ${isGap ? "border-blue-200 dark:border-blue-900/70 bg-blue-50/40 dark:bg-blue-950/20" : "border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/20"} flex flex-col justify-between gap-2">
              <div>
                <div class="flex items-center justify-between">
                  <span class="font-extrabold text-xs sm:text-sm text-slate-900 dark:text-white">${item.month}</span>
                  <span class="num text-[11px] font-bold ${isGap ? "text-blue-600 dark:text-blue-400" : "text-emerald-600 dark:text-emerald-400"}">
                    ${histCash > 0 ? formatShortVND(histCash) : histCp > 0 ? `+${histCp} CP` : "Tháng trống"}
                  </span>
                </div>
                ${monthlyCount[idx] > 0 ? `<div class="mt-1.5 text-[10px] text-slate-500 dark:text-slate-400 font-semibold">${monthlyCount[idx]} đợt • ${monthlyTickers[idx].join(", ")}${histCash > 0 && histCp > 0 ? ` • +${histCp} cp thưởng` : ""}</div>` : ""}
${item.owned.length > 0 ? `
                  <div class="mt-2 flex flex-wrap gap-1">
                    ${item.owned.map((o) => `<span class="px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/70 text-emerald-800 dark:text-emerald-200 text-[10px] font-semibold">${o}</span>`).join("")}
                  </div>
                ` : ""}
                ${item.suggested.length > 0 ? `
                  <div class="mt-1.5 flex flex-wrap gap-1">
                    ${item.suggested.map((s) => `<span class="px-1.5 py-0.5 rounded bg-blue-100 dark:bg-blue-900/70 text-blue-800 dark:text-blue-200 text-[10px] font-semibold">+ ${s}</span>`).join("")}
                  </div>
                ` : ""}
              </div>
              <p class="text-[11px] text-slate-500 dark:text-slate-400 leading-snug pt-1 border-t border-slate-200/50 dark:border-slate-800">${item.tip}</p>
            </div>
          `;
    }).join("");
  }
  const screenerBody = document.getElementById("dividend-screener-tbody");
  if (screenerBody) {
    screenerBody.innerHTML = getScreenedCore().map((s) => `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
            <td class="py-2 px-2 font-extrabold text-slate-900 dark:text-white">${s.ticker}</td>
            <td class="py-2 px-2"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">${s.rank} (${s.score})</span></td>
            <td class="num py-2 px-2 text-right">${s.price.toLocaleString("vi-VN")}</td>
            <td class="num py-2 px-2 text-right font-bold text-emerald-600 dark:text-emerald-400">${s.yieldPct}</td>
            <td class="num py-2 px-2 text-right">${s.div5y.toLocaleString("vi-VN")}</td>
            <td class="num py-2 px-2 text-center font-semibold">${s.payouts}</td>
            <td class="py-2 px-2 text-slate-600 dark:text-slate-300">${s.monthsText}</td>
            <td class="num py-2 px-2 text-right text-slate-500">${s.roe} / ${s.pe}</td>
            <td class="py-2 px-2">
              ${s.owned ? '<span class="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">Đang nắm giữ</span>' : s.priority ? '<span class="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold">Ưu tiên lấp tháng</span>' : '<span class="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px]">Theo dõi</span>'}
            </td>
          </tr>
        `).join("");
  }
  const mCtx = document.getElementById("dividend-monthly-chart");
  if (mCtx) {
    if (charts.divMonthly) charts.divMonthly.destroy();
    const isDark = document.documentElement.classList.contains("dark");
    const textColor = isDark ? "#94a3b8" : "#64748b";
    const gridColor = isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(148, 163, 184, 0.2)";
    charts.divMonthly = new Chart(mCtx, {
      type: "bar",
      data: {
        labels: ["T1", "T2", "T3", "T4", "T5", "T6", "T7", "T8", "T9", "T10", "T11", "T12"],
        datasets: [
          {
            label: "Tiền mặt thực nhận (VNĐ)",
            data: monthlyCash,
            backgroundColor: monthlyCash.map((v) => v === 0 ? "rgba(59, 130, 246, 0.25)" : "#10b981"),
            borderRadius: 6
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { grid: { display: false }, ticks: { color: textColor, font: { size: 11, weight: "bold" } } },
          y: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 11 }, callback: (v) => (v / 1e3).toFixed(0) + "k" } }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Tiền mặt: ${formatVND(ctx.parsed.y)} | CP thưởng: ${monthlyStocks[ctx.dataIndex]} cp`
            }
          }
        }
      }
    });
  }
  const barCtx = document.getElementById("dividend-bar-chart");
  if (barCtx) {
    if (charts.divByTicker) charts.divByTicker.destroy();
    const isDark = document.documentElement.classList.contains("dark");
    const textColor = isDark ? "#94a3b8" : "#64748b";
    const gridColor = isDark ? "rgba(148, 163, 184, 0.12)" : "rgba(148, 163, 184, 0.2)";
    const sortedTickers = Object.entries(byTickerCash).sort((a, b) => b[1] - a[1]);
    charts.divByTicker = new Chart(barCtx, {
      type: "bar",
      data: {
        labels: sortedTickers.map((x) => x[0]),
        datasets: [{
          label: "Cổ tức tiền mặt sau thuế (VNĐ)",
          data: sortedTickers.map((x) => x[1]),
          backgroundColor: "#059669",
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          x: { grid: { display: false }, ticks: { color: textColor, font: { size: 11, weight: "bold" } } },
          y: { grid: { color: gridColor }, ticks: { color: textColor, font: { size: 11 }, callback: (v) => (v / 1e3).toFixed(0) + "k" } }
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => formatVND(c.parsed.y) } }
        }
      }
    });
  }
  const divBody = document.getElementById("dividend-tbody");
  if (divBody) {
    const list = appData.dividends.map((d, idx) => ({ d, idx })).filter((x) => filterType === "ALL" || x.d.type === filterType);
    divBody.innerHTML = list.map(({ d, idx }) => `
          <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
            <td class="num py-2.5 px-2.5 text-slate-500">${d.date}</td>
            <td class="py-2.5 px-2.5 font-extrabold">${d.ticker}</td>
            <td class="py-2.5 px-2.5 text-xs">${d.broker}</td>
            <td class="py-2.5 px-2.5">
              <span class="px-2 py-0.5 rounded-full text-[11px] font-semibold ${d.type === "Tiền mặt" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300"}">${d.type}</span>
            </td>
            <td class="num py-2.5 px-2.5 text-right">${d.rate || "—"}</td>
            <td class="num py-2.5 px-2.5 text-right">${Number(d.shares || 0).toLocaleString("vi-VN")}</td>
            <td class="num py-2.5 px-2.5 text-right font-bold text-emerald-600 dark:text-emerald-400">${d.netCash > 0 ? formatVND(d.netCash) : "—"}</td>
            <td class="num py-2.5 px-2.5 text-right font-bold text-blue-600 dark:text-blue-400">${d.stockReceived > 0 ? "+" + d.stockReceived + " CP" : "—"}</td>
            <td class="py-2.5 px-2.5 whitespace-nowrap text-right">
              <button type="button" onclick="openDividendEdit(${idx})" title="Sửa" class="px-1.5 text-slate-400 hover:text-emerald-600">✎</button>
              <button type="button" onclick="deleteDividend(${idx})" title="Xóa" class="px-1.5 text-slate-400 hover:text-rose-600">🗑</button>
            </td>
          </tr>
        `).join("");
  }
}
function getScreenedCore() {
  if (!Array.isArray(appData.screenedCore) || !appData.screenedCore.length) {
    appData.screenedCore = JSON.parse(JSON.stringify(SCREENED_DIVIDEND_CORE));
  }
  const held = new Set((appData.openPositions || []).map((p) => p.ticker));
  appData.screenedCore.forEach((s) => {
    s.owned = held.has(s.ticker);
  });
  return appData.screenedCore;
}
function renderCoreManageTable() {
  const tb = document.getElementById("core-manage-tbody");
  if (!tb) return;
  const list = getScreenedCore();
  tb.innerHTML = list.map((s, i) => `
        <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
          <td class="py-2 px-2 font-extrabold">${s.ticker}</td>
          <td class="py-2 px-2 text-xs">${s.rank || ""} ${s.score != null ? "(" + s.score + ")" : ""}</td>
          <td class="num py-2 px-2 text-right">${Number(s.price || 0).toLocaleString("vi-VN")}</td>
          <td class="num py-2 px-2 text-right text-emerald-600 dark:text-emerald-400 font-bold">${s.yieldPct || "—"}</td>
          <td class="py-2 px-2 text-xs text-slate-500">${s.monthsText || "—"}</td>
          <td class="py-2 px-2 text-right whitespace-nowrap">
            <button type="button" onclick="openCoreStockEdit(${i})" class="px-1.5 text-slate-400 hover:text-emerald-600">✎</button>
            <button type="button" onclick="deleteCoreStock(${i})" class="px-1.5 text-slate-400 hover:text-rose-600">🗑</button>
          </td>
        </tr>`).join("") || '<tr><td colspan="6" class="py-3 px-2 text-slate-400 text-xs">Chưa có mã — thêm thủ công hoặc import Sheet.</td></tr>';
}
const _renderDivSection = renderDividendsSection;
renderDividendsSection = function() {
  _renderDivSection();
  renderCoreManageTable();
};
window.deleteCoreStock = async function(i) {
  const list = getScreenedCore();
  const s = list[i];
  if (!s) return;
  if (!await showPwaConfirmModal({ title: "Xóa mã khỏi bộ lọc Core", message: "Xóa mã " + s.ticker + " khỏi bộ lọc Core?", danger: true, confirmText: "Xóa" })) return;
  list.splice(i, 1);
  saveData();
  renderDividendsSection();
  showToast("Đã xóa " + s.ticker + " khỏi Core");
};
window.closeCoreStockEdit = function() {
  const o = document.getElementById("core-edit-overlay");
  if (o) o.remove();
};
window.openCoreStockEdit = function(i) {
  const list = getScreenedCore();
  const s = i >= 0 ? list[i] : { ticker: "", rank: "A | Core", score: 80, price: 0, yieldPct: "", div5y: 0, payouts: 1, monthsText: "", roe: "", pe: "", owned: false, priority: true };
  const inp = "w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700";
  const o = document.createElement("div");
  o.id = "core-edit-overlay";
  o.className = "fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50";
  o.innerHTML = '<div class="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto"><h3 class="font-bold text-base text-slate-900 dark:text-white">' + (i >= 0 ? "Sửa mã Core" : "Thêm mã Core") + '</h3><div class="grid grid-cols-2 gap-3"><label class="font-semibold">Mã CP<input id="ce-ticker" value="' + (s.ticker || "") + '" class="' + inp + ' uppercase font-bold" /></label><label class="font-semibold">Xếp loại<input id="ce-rank" value="' + (s.rank || "A | Core") + '" class="' + inp + '" /></label><label class="font-semibold">Score<input id="ce-score" type="number" value="' + (s.score || 0) + '" class="' + inp + ' num" /></label><label class="font-semibold">Giá<input id="ce-price" type="number" value="' + (s.price || 0) + '" class="' + inp + ' num" /></label><label class="font-semibold">Yield (vd 9.3%)<input id="ce-yield" value="' + (s.yieldPct || "") + '" class="' + inp + '" /></label><label class="font-semibold">CT 5Y (đ/năm)<input id="ce-div5y" type="number" value="' + (s.div5y || 0) + '" class="' + inp + ' num" /></label><label class="font-semibold">Đợt/năm<input id="ce-payouts" type="number" value="' + (s.payouts || 1) + '" class="' + inp + ' num" /></label><label class="font-semibold">Tháng chi trả<input id="ce-months" value="' + (s.monthsText || "") + '" class="' + inp + '" /></label><label class="font-semibold">ROE<input id="ce-roe" value="' + (s.roe || "") + '" class="' + inp + '" /></label><label class="font-semibold">P/E<input id="ce-pe" value="' + (s.pe || "") + '" class="' + inp + '" /></label><label class="font-semibold col-span-2 flex items-center gap-2"><input id="ce-priority" type="checkbox" ' + (s.priority ? "checked" : "") + ' class="accent-emerald-600" /> Ưu tiên lấp tháng trống</label></div><div class="flex justify-end gap-2 pt-1"><button type="button" onclick="closeCoreStockEdit()" class="px-4 py-2 rounded-xl font-semibold border border-slate-200 dark:border-slate-700">Hủy</button><button type="button" onclick="saveCoreStockEdit(' + i + ')" class="px-4 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Lưu</button></div></div>';
  document.body.appendChild(o);
};
window.saveCoreStockEdit = function(i) {
  const ticker = (document.getElementById("ce-ticker").value || "").trim().toUpperCase();
  if (!ticker) return showToast("Nhập mã CP", "error");
  const row = {
    ticker,
    rank: document.getElementById("ce-rank").value.trim() || "A | Core",
    score: Number(document.getElementById("ce-score").value) || 0,
    price: Number(document.getElementById("ce-price").value) || 0,
    yieldPct: document.getElementById("ce-yield").value.trim(),
    div5y: Number(document.getElementById("ce-div5y").value) || 0,
    payouts: Number(document.getElementById("ce-payouts").value) || 1,
    monthsText: document.getElementById("ce-months").value.trim(),
    roe: document.getElementById("ce-roe").value.trim(),
    pe: document.getElementById("ce-pe").value.trim(),
    priority: document.getElementById("ce-priority").checked,
    owned: false
  };
  const list = getScreenedCore();
  if (i >= 0) list[i] = row;
  else list.push(row);
  list.sort((a, b) => (b.score || 0) - (a.score || 0));
  appData.screenedCore = list;
  closeCoreStockEdit();
  saveData();
  renderDividendsSection();
  showToast("Đã lưu mã Core " + ticker);
};
function sheetToCsvUrl(url) {
  const u = (url || "").trim();
  if (!u) return "";
  if (/export\?format=csv/i.test(u) || /gviz\/tq\?.*out:csv/i.test(u) || u.endsWith(".csv")) return u;
  const m = u.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (!m) return u;
  let gid = "0";
  const g = u.match(/[?#&]gid=([0-9]+)/);
  if (g) gid = g[1];
  return "https://docs.google.com/spreadsheets/d/" + m[1] + "/gviz/tq?tqx=out:csv&gid=" + gid;
}
function parseCsv(text) {
  const rows = [];
  let row = [], cell = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (inQ) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') inQ = false;
      else cell += ch;
    } else {
      if (ch === '"') inQ = true;
      else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\n" || ch === "\r") {
        if (ch === "\r" && next === "\n") i++;
        row.push(cell);
        cell = "";
        if (row.some((c) => String(c).trim() !== "")) rows.push(row);
        row = [];
      } else cell += ch;
    }
  }
  if (cell.length || row.length) {
    row.push(cell);
    if (row.some((c) => String(c).trim() !== "")) rows.push(row);
  }
  return rows;
}
function normHeader(h) {
  return String(h || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9%\/]+/g, "");
}
function parseVNNumber(v) {
  if (v == null || v === "") return 0;
  let s = String(v).trim();
  if (!s) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/%/g, "").replace(/\s/g, "").replace(",", ".");
  const n = parseFloat(s.replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? 0 : n;
}
window.importCoreFromSheet = async function() {
  const status = document.getElementById("core-sheet-status");
  const rawUrl = (document.getElementById("core-sheet-url") || {}).value || appData.coreSheetUrl || "";
  const csvUrl = sheetToCsvUrl(rawUrl);
  if (!csvUrl) {
    if (status) status.textContent = "Dán link Google Sheet trước.";
    return showToast("Thiếu link Sheet", "error");
  }
  if (status) status.textContent = "Đang tải & lọc dữ liệu từ Sheet...";
  try {
    const proxies = [
      csvUrl,
      "https://api.allorigins.win/raw?url=" + encodeURIComponent(csvUrl),
      "https://corsproxy.io/?" + encodeURIComponent(csvUrl)
    ];
    let text = null, lastErr = null;
    for (const u of proxies) {
      try {
        const r = await fetch(u, { cache: "no-store" });
        if (!r.ok) throw new Error("HTTP " + r.status);
        text = await r.text();
        if (text && text.length > 10 && !/sign in|accounts\.google|<html/i.test(text.slice(0, 300))) break;
        lastErr = new Error("Sheet chưa public hoặc trả về trang đăng nhập");
        text = null;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!text) throw lastErr || new Error("Không đọc được Sheet");
    const rows = parseCsv(text);
    if (rows.length < 2) throw new Error("CSV trống hoặc không parse được");
    const headers = rows[0].map(normHeader);
    const col = (...names) => {
      for (const n of names) {
        const target = normHeader(n);
        let i = headers.indexOf(target);
        if (i >= 0) return i;
        i = headers.findIndex((h) => h.includes(target) || target.includes(h));
        if (i >= 0) return i;
      }
      return -1;
    };
    const iTicker = col("ma", "ticker", "macp", "symbol", "code");
    if (iTicker < 0) throw new Error("Không thấy cột Mã / Ticker");
    const iRank = col("xeploai", "rank", "loai", "grade");
    const iScore = col("tongdiem/100", "tongdiem", "score", "diem");
    const iPrice = col("giahientai", "gia", "price", "gialoc", "close");
    const iYield = col("%cotuc tcbs", "%cotuctcbs", "cotuctcbs", "yield", "tysuat");
    const iDiv5y = col("cotuctien5y(d/nam)", "cotuctien5y", "div5y", "ct5y");
    const iPayouts = col("sodottra/nam", "sodottra", "payouts", "dotnam");
    const iMonths = col("thangtracotuc", "thangtra", "months", "thang");
    const iRoe = col("roe%", "roe");
    const iPe = col("p/e", "pe");
    const iNote = col("ghichu", "note");
    const iPriority = col("priority", "uutien");
    const out = [];
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const ticker = String(row[iTicker] || "").trim().toUpperCase();
      if (!ticker || ticker.length > 12 || !/^[A-Z0-9]+$/.test(ticker)) continue;
      let yieldPct = iYield >= 0 ? String(row[iYield] || "").trim() : "";
      if (yieldPct) {
        const n = parseVNNumber(yieldPct);
        if (n > 0) yieldPct = (n <= 1 ? (n * 100).toFixed(1) : n.toFixed(1)).replace(/\.0$/, "") + "%";
        else if (!/%/.test(yieldPct)) yieldPct = yieldPct + "%";
      }
      const score = iScore >= 0 ? parseVNNumber(row[iScore]) : 0;
      const price = iPrice >= 0 ? Math.round(parseVNNumber(row[iPrice])) : 0;
      const rankRaw = iRank >= 0 ? String(row[iRank] || "").trim() : "";
      const rank = rankRaw || (score >= 85 ? "A+ | Core" : score >= 70 ? "A | Core" : "Theo dõi");
      const priRaw = iPriority >= 0 ? String(row[iPriority] || "").toLowerCase() : "";
      const monthsText = iMonths >= 0 ? String(row[iMonths] || "").trim() : "";
      const priority = /1|true|yes|uu|x|✓|✔/.test(priRaw) || /A\+/.test(rank) || score >= 85;
      out.push({
        ticker,
        rank,
        score,
        price,
        yieldPct,
        div5y: iDiv5y >= 0 ? Math.round(parseVNNumber(row[iDiv5y])) : 0,
        payouts: iPayouts >= 0 ? Math.round(parseVNNumber(row[iPayouts])) || 1 : 1,
        monthsText,
        roe: iRoe >= 0 ? String(row[iRoe] || "").trim() + (String(row[iRoe] || "").includes("%") ? "" : row[iRoe] ? "%" : "") : "",
        pe: iPe >= 0 ? String(row[iPe] || "").trim() + (String(row[iPe] || "").includes("x") ? "" : row[iPe] ? "x" : "") : "",
        priority,
        owned: false,
        note: iNote >= 0 ? String(row[iNote] || "").trim() : ""
      });
    }
    if (!out.length) throw new Error("Không có dòng mã hợp lệ — kiểm tra cột Mã");
    out.sort((a, b) => (b.score || 0) - (a.score || 0));
    appData.screenedCore = out;
    appData.coreSheetUrl = rawUrl.trim();
    saveData();
    renderDividendsSection();
    if (status) status.textContent = "Đã lọc " + out.length + " mã từ Sheet (sort theo TỔNG ĐIỂM). Cập nhật lúc " + (/* @__PURE__ */ new Date()).toLocaleString("vi-VN");
    showToast("Đã import " + out.length + " mã Core từ Sheet");
  } catch (e) {
    const msg = e && e.message ? e.message : String(e);
    if (status) status.textContent = "Lỗi: " + msg;
    showToast("Import Sheet thất bại: " + msg, "error");
  }
};
window.deleteDividend = async function deleteDividend(idx) {
  const d = appData.dividends[idx];
  if (!d) return;
  if (!await showPwaConfirmModal({ title: "Xóa đợt cổ tức", message: "Xóa đợt cổ tức " + d.ticker + " ngày " + d.date + "?", danger: true, confirmText: "Xóa" })) return;
  appData.dividends.splice(idx, 1);
  saveData();
  renderDividendsSection();
  if (typeof updateAdvisorHealthScore === "function") updateAdvisorHealthScore();
  showToast("Đã xóa cổ tức " + d.ticker);
};
window.closeDividendEdit = function closeDividendEdit2() {
  const o = document.getElementById("div-edit-overlay");
  if (o) o.remove();
};
window.openDividendEdit = function openDividendEdit(idx) {
  const d = appData.dividends[idx];
  if (!d) return;
  const [dd, mm, yy] = (d.date || "").split("/");
  const iso = yy ? yy + "-" + String(mm).padStart(2, "0") + "-" + String(dd).padStart(2, "0") : "";
  const isCash = d.type === "Tiền mặt";
  const val = isCash ? d.shares > 0 ? Math.round((d.netCash || 0) / 0.95 / d.shares) : 0 : d.stockReceived || 0;
  const inp = "w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700";
  const o = document.createElement("div");
  o.id = "div-edit-overlay";
  o.className = "fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50";
  o.innerHTML = '<div class="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto"><h3 class="font-bold text-base text-slate-900 dark:text-white">Sửa đợt cổ tức</h3><div class="grid grid-cols-2 gap-3"><label class="font-semibold">Mã CP<input id="de-ticker" value="' + (d.ticker || "") + '" class="' + inp + ' uppercase font-bold" /></label><label class="font-semibold">Ngày<input id="de-date" type="date" value="' + iso + '" class="' + inp + '" /></label><label class="font-semibold">Loại<select id="de-type" class="' + inp + '"><option value="Tiền mặt"' + (isCash ? " selected" : "") + '>Tiền mặt</option><option value="Cổ phiếu"' + (!isCash ? " selected" : "") + '>Cổ phiếu</option></select></label><label class="font-semibold">Sàn<select id="de-broker" class="' + inp + '"><option' + (d.broker === "VPS" ? " selected" : "") + ">VPS</option><option" + (d.broker === "TCBS" ? " selected" : "") + '>TCBS</option></select></label><label class="font-semibold">KL chốt quyền<input id="de-shares" type="number" min="1" value="' + (d.shares || 0) + '" class="' + inp + ' num" /></label><label class="font-semibold">' + (isCash ? "Mức CT / CP (đ)" : "Số CP nhận thêm") + '<input id="de-val" type="number" min="0" value="' + val + '" class="' + inp + ' num" /></label><label class="font-semibold col-span-2">Ghi chú<input id="de-note" value="' + String(d.note || "").replace(/"/g, "&quot;") + '" class="' + inp + '" /></label></div><div class="flex justify-end gap-2 pt-1"><button type="button" onclick="closeDividendEdit()" class="px-4 py-2 rounded-xl font-semibold border border-slate-200 dark:border-slate-700">Hủy</button><button type="button" onclick="saveDividendEdit(' + idx + ')" class="px-4 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Lưu</button></div></div>';
  document.body.appendChild(o);
  if (window.lucide) safeCreateIcons();
};
window.saveDividendEdit = function saveDividendEdit(idx) {
  const d = appData.dividends[idx];
  if (!d) return;
  const ticker = (document.getElementById("de-ticker").value || "").trim().toUpperCase();
  const raw = document.getElementById("de-date").value;
  const type = document.getElementById("de-type").value;
  const broker = document.getElementById("de-broker").value;
  const shares = Number(document.getElementById("de-shares").value);
  const val = Number(document.getElementById("de-val").value);
  const note = (document.getElementById("de-note").value || "").trim();
  if (!ticker || !(shares > 0)) return showToast("Nhập đủ mã và khối lượng", "error");
  const parts = raw ? raw.split("-") : [];
  const monthNum = parts.length === 3 ? parseInt(parts[1], 10) : d.monthNum || 1;
  const dateFormatted = parts.length === 3 ? parts[2] + "/" + parts[1] + "/" + parts[0] : d.date;
  let netCash = 0, stockReceived = 0, rateStr = d.rate || "";
  if (type === "Tiền mặt") {
    netCash = Math.round(shares * val * 0.95);
    rateStr = (val / 1e4 * 100).toFixed(1) + "%";
  } else {
    stockReceived = Math.round(val);
    rateStr = shares > 0 ? (stockReceived / shares * 100).toFixed(1) + "%" : rateStr;
  }
  appData.dividends[idx] = { date: dateFormatted, monthNum, ticker, broker, type, rate: rateStr, shares, netCash, stockReceived, note: note || d.note || "" };
  closeDividendEdit();
  saveData();
  renderDividendsSection();
  if (typeof updateAdvisorHealthScore === "function") updateAdvisorHealthScore();
  showToast("Đã cập nhật cổ tức " + ticker);
};
window.handleAddDividend = function handleAddDividend(e) {
  e.preventDefault();
  const ticker = document.getElementById("div-ticker").value.trim().toUpperCase();
  const rawDate = document.getElementById("div-date").value;
  const type = document.getElementById("div-type").value;
  const broker = document.getElementById("div-broker").value;
  const shares = Number(document.getElementById("div-shares").value);
  const val = Number(document.getElementById("div-value").value);
  if (!ticker || !shares || !val) return;
  const dateParts = rawDate ? rawDate.split("-") : [];
  const monthNum = dateParts.length === 3 ? parseInt(dateParts[1], 10) : (/* @__PURE__ */ new Date()).getMonth() + 1;
  const dateFormatted = dateParts.length === 3 ? `${dateParts[2]}/${dateParts[1]}/${dateParts[0]}` : (/* @__PURE__ */ new Date()).toLocaleDateString("vi-VN");
  let netCash = 0;
  let stockReceived = 0;
  let rateStr = "";
  if (type === "Tiền mặt") {
    netCash = Math.round(shares * val * 0.95);
    rateStr = (val / 1e4 * 100).toFixed(1) + "%";
  } else {
    stockReceived = Math.round(val);
    rateStr = (stockReceived / shares * 100).toFixed(1) + "%";
  }
  appData.dividends.unshift({
    date: dateFormatted,
    monthNum,
    ticker,
    broker,
    type,
    rate: rateStr,
    shares,
    netCash,
    stockReceived,
    note: "Ghi nhận mới"
  });
  {
    const _p = divDateParts(dateFormatted);
    if (_p) divCalYear = _p.y;
  }
  saveData();
  e.target.reset();
  renderDividendsSection();
  if (typeof updateAdvisorHealthScore === "function") updateAdvisorHealthScore();
  showToast(`Đã thêm cổ tức ${ticker} (${netCash > 0 ? formatVND(netCash) : "+" + stockReceived + " CP"})`);
};
function updateAdvisorHealthScore() {
  const snap = getCurrentSnapshot();
  const m = calculatePyramidMetrics(snap);
  let score = 88;
  if (m.pct1 < 15) score -= 6;
  if (m.pct4 > 10) score -= 8;
  if (m.pct3 >= 25 && m.pct3 <= 50) score += 4;
  score = Math.min(98, Math.max(60, score));
  document.getElementById("advisor-health-score").innerHTML = `${score}<span class="text-lg text-slate-300">/100</span>`;
  document.getElementById("advisor-health-label").textContent = score >= 85 ? "Rất Vững Vàng" : score >= 75 ? "Cân Đối Tốt" : "Cần Tái Cơ Cấu";
  document.getElementById("advisor-summary-text").textContent = `Tại kỳ ${snap.label}, tổng tài sản ròng đạt ${formatVND(m.total)}. Bạn đã chốt lời thành công danh mục vàng SJC 162tr để khóa lợi nhuận vào Tiết kiệm 200tr (Tầng 2) và giữ tỷ trọng cổ phiếu/CCQ ở mức ${m.pct3.toFixed(1)}% cùng tỷ lệ thắng giao dịch ấn tượng (+28.09 triệu đ lợi nhuận ròng đã chốt).`;
  document.getElementById("advisor-strengths-list").innerHTML = `
        <li class="flex items-start gap-2"><span class="text-emerald-500 font-bold">•</span><span><strong>Chốt lời vĩ mô xuất sắc:</strong> Thoát đỉnh vàng 271tr → 162tr và chuyển ngay 200tr sang tiết kiệm kỳ hạn 6 tháng, bảo toàn thành quả.</span></li>
        <li class="flex items-start gap-2"><span class="text-emerald-500 font-bold">•</span><span><strong>Kỷ luật Profit Factor cao (4.44x):</strong> Tổng lãi thắng +36.25tr so với tổng cắt lỗ -8.17tr nhờ gồng lãi tốt ở VPB (+105%), CTG (+77%), PLX (+69%).</span></li>
        <li class="flex items-start gap-2"><span class="text-emerald-500 font-bold">•</span><span><strong>Dòng tiền cổ tức kép:</strong> Thu về hơn 7.33 triệu đ tiền mặt sau thuế + 973 cổ phiếu thưởng giúp hạ giá vốn tự nhiên.</span></li>
      `;
  document.getElementById("advisor-warnings-list").innerHTML = `
        <li class="flex items-start gap-2"><span class="text-amber-500 font-bold">•</span><span><strong>Tầng 1 Phòng thủ hơi mỏng (${m.pct1.toFixed(1)}%):</strong> Sau khi bán hết vàng SJC, Tầng 1 chỉ còn 50tr tiền mặt và 7.5tr bảo hiểm (thấp hơn mức chuẩn 30–40%).</span></li>
        <li class="flex items-start gap-2"><span class="text-amber-500 font-bold">•</span><span><strong>Lỗ hổng cổ tức Tháng 1 & Tháng 4:</strong> Trong 36 đợt cổ tức lịch sử, dòng tiền đang tập trung mạnh vào T5–T10 nhưng trống hoàn toàn Tháng 1 và Tháng 4.</span></li>
        <li class="flex items-start gap-2"><span class="text-amber-500 font-bold">•</span><span><strong>Ngưỡng rủi ro Crypto (${m.pct4.toFixed(1)}%):</strong> Đang ở 42 triệu đ, tiệm cận trần an toàn 10% tổng tài sản — không nên bơm thêm vốn gốc vào tầng này.</span></li>
      `;
  document.getElementById("advisor-actions-list").innerHTML = `
        <li class="flex items-start gap-2"><span class="text-blue-500 font-bold">1.</span><span><strong>Lấp kín lịch cổ tức 12 tháng:</strong> Trích một phần vốn mới hoặc lãi tiết kiệm vào <strong>QNS</strong> (Yield 9.3%, trả T1 & T4) và <strong>IDC</strong> (Yield 9.4%, trả T7 & T12).</span></li>
        <li class="flex items-start gap-2"><span class="text-blue-500 font-bold">2.</span><span><strong>Gia cố đệm phòng thủ Tầng 1:</strong> Tích lũy thêm tiền mặt linh hoạt hoặc vàng nhẫn khi điều chỉnh để đưa Tầng 1 lên vùng 15–20%.</span></li>
        <li class="flex items-start gap-2"><span class="text-blue-500 font-bold">3.</span><span><strong>Tối ưu phí giao dịch:</strong> Ưu tiên đặt lệnh mua tích sản mới trên <strong>TCBS (0.03% phí Sở)</strong> thay vì VPS (0.20%) để tiết kiệm phí môi giới đáng kể.</span></li>
      `;
}
window.updateRebalanceSimulator = function updateRebalanceSimulator2() {
  const snap = getCurrentSnapshot();
  const m = calculatePyramidMetrics(snap);
  const newCap = Math.max(0, Number(document.getElementById("sim-new-capital")?.value) || 0);
  const p1 = Number(document.getElementById("sim-pct-t1")?.value) || 0;
  const p2 = Number(document.getElementById("sim-pct-t2")?.value) || 0;
  const p3 = Number(document.getElementById("sim-pct-t3")?.value) || 0;
  document.getElementById("sim-lbl-t1").textContent = p1 + "%";
  document.getElementById("sim-lbl-t2").textContent = p2 + "%";
  document.getElementById("sim-lbl-t3").textContent = p3 + "%";
  const sumPct = p1 + p2 + p3;
  const norm = sumPct > 0 ? 100 / sumPct : 0;
  const addT1 = newCap * (p1 * norm / 100);
  const addT2 = newCap * (p2 * norm / 100);
  const addT3 = newCap * (p3 * norm / 100);
  const newTotal = m.total + newCap;
  const cards = [
    { title: "Tầng 1 Phòng Thủ Mới", add: addT1, total: m.tier1 + addT1, color: "text-blue-600 dark:text-blue-400" },
    { title: "Tầng 2 Thu Nhập Mới", add: addT2, total: m.tier2 + addT2, color: "text-amber-600 dark:text-amber-400" },
    { title: "Tầng 3 Tăng Trưởng Mới", add: addT3, total: m.tier3 + addT3, color: "text-emerald-600 dark:text-emerald-400" },
    { title: "Tầng 4 Crypto (Giữ nguyên)", add: 0, total: m.tier4, color: "text-rose-600 dark:text-rose-400" }
  ];
  const grid = document.getElementById("simulator-result-grid");
  if (grid) {
    grid.innerHTML = cards.map((c) => {
      const pct = newTotal > 0 ? (c.total / newTotal * 100).toFixed(1) : "0.0";
      return `
            <div class="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80">
              <div class="text-xs font-semibold text-slate-500 dark:text-slate-400">${c.title}</div>
              <div class="num text-base font-extrabold mt-1 ${c.color}">${formatVND(c.total)} (${pct}%)</div>
              <div class="text-[11px] text-slate-400 mt-0.5">${c.add > 0 ? "+" + formatVND(c.add) + " vốn mới" : "Tỷ trọng tự động giảm về " + pct + "%"}</div>
            </div>
          `;
    }).join("");
  }
};
window.exportPortfolioCSV = function exportPortfolioCSV() {
  const rows = [
    ["Ma_CP", "San", "Nganh", "KL_Goc", "CP_Co_Tuc", "Tong_KL", "Gia_Von_TB", "Gia_Thi_Truong", "Gia_Tri_Thi_Truong"],
    ...appData.openPositions.map((p) => [
      p.ticker,
      p.broker,
      p.sector,
      p.qty,
      p.divQty || 0,
      p.qty + (p.divQty || 0),
      p.avgCost,
      p.marketPrice,
      (p.qty + (p.divQty || 0)) * p.marketPrice
    ])
  ];
  const csvContent = "\uFEFF" + rows.map((r) => r.join(",")).join("\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "DEVIC_Danh_Muc_Co_Phieu.csv";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Đã xuất file CSV danh mục cổ phiếu!");
};
window.exportBackupJSON = function exportBackupJSON() {
  const blob = new Blob([JSON.stringify(stripSecrets(appData), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "DEVIC_Wealth_Backup.json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Đã tải file sao lưu JSON!");
};
window.confirmResetFactoryData = async function confirmResetFactoryData() {
  const ok = await showPwaConfirmModal({
    title: "Khôi phục dữ liệu gốc mặc định",
    message: "Khôi phục dữ liệu gốc sẽ thay thế số liệu hiện tại bằng bộ dữ liệu mặc định ban đầu. Hệ thống sẽ tự chụp 1 bản sao lưu dự phòng trên máy trước khi thực hiện. Tiếp tục?",
    danger: true,
    confirmText: "Sao lưu & Khôi phục gốc"
  });
  if (!ok) return;
  await saveBackupSnapshot(appData, "pre_reset", "Sao lưu trước khi khôi phục dữ liệu gốc");
  const keep = { ai: appData.ai, sync: appData.sync };
  appData = normalizeLoaded(ensureRecordIds(JSON.parse(JSON.stringify(DEFAULT_DATA))));
  appData.ai = keep.ai;
  appData.sync = keep.sync;
  saveData();
  initApp();
  await renderBackupSnapshotsList();
  showToast("Đã khôi phục dữ liệu gốc (bản cũ đã được sao lưu cục bộ).");
};
function buildPortfolioContextSummary() {
  const snap = getCurrentSnapshot();
  const m = calculatePyramidMetrics(snap);
  const stockLines = appData.openPositions.map((p) => {
    const totalQty = p.qty + (p.divQty || 0);
    const cost = p.qty * p.avgCost;
    const val = totalQty * p.marketPrice;
    const pnlPct = cost > 0 ? ((val - cost) / cost * 100).toFixed(1) : "0.0";
    return `- ${p.ticker} (${p.sector}, ${p.broker}): ${totalQty} cp (gồm ${p.divQty || 0} cp cổ tức), vốn TB ${p.avgCost.toLocaleString("vi-VN")}đ, giá TT ${p.marketPrice.toLocaleString("vi-VN")}đ, giá trị ${formatShortVND(val)} (${pnlPct}%)`;
  }).join("\n");
  const totalCashDiv = appData.dividends.reduce((sum, d) => sum + (d.netCash || 0), 0);
  return `
DỮ LIỆU TÀI CHÍNH THỰC TẾ CỦA KHÁCH HÀNG (DEVIC):
1. Kỳ theo dõi hiện tại: ${snap.label}
- Tổng tài sản ròng: ${formatVND(m.total)}
- Tầng 1 (Phòng thủ: Tiền mặt ${formatShortVND(snap.cash)}, Vàng ${formatShortVND(snap.gold)}, Bảo hiểm ${formatShortVND(snap.insurance)}): ${formatVND(m.tier1)} (${m.pct1.toFixed(1)}% - Chuẩn 30-40%)
- Tầng 2 (Tạo thu nhập: Tiết kiệm ${formatShortVND(snap.savings)}, Trái phiếu VHM ${formatShortVND(snap.bonds)}): ${formatVND(m.tier2)} (${m.pct2.toFixed(1)}% - Chuẩn 20-30%)
- Tầng 3 (Tăng trưởng: Cổ phiếu ${formatShortVND(snap.stocks)}, CCQ TCBS ${formatShortVND(snap.fundTcbs)}, CCQ Topi ${formatShortVND(snap.fundTopi)}): ${formatVND(m.tier3)} (${m.pct3.toFixed(1)}% - Chuẩn 25-35%)
- Tầng 4 (Rủi ro: Crypto): ${formatVND(m.tier4)} (${m.pct4.toFixed(1)}% - Ngưỡng an toàn <10%)
- Ghi chú kỳ: ${snap.note || "Không có"}

2. Danh mục 11 cổ phiếu đang nắm giữ:
${stockLines}
- Lợi nhuận đã chốt thực chiến (2021-2026): +${formatVND(appData.realizedStats.netProfit)} (Profit Factor ~4.44x).

3. Cổ tức & Bộ lọc cổ phiếu cổ tức Level 2:
- Tổng cổ tức tiền mặt đã nhận sau thuế (${appData.dividends.length} đợt): ${formatVND(totalCashDiv)} + ${appData.dividends.reduce((x, d) => x + (d.stockReceived || 0), 0)} cổ phiếu thưởng.
- Tháng đã có cổ tức tiền mặt: ${[...new Set(appData.dividends.filter((d) => d.netCash > 0).map((d) => d.monthNum))].sort((x, y) => x - y).join(", ") || "chưa có"}; các tháng còn trống: ${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter((m2) => !appData.dividends.some((d) => d.netCash > 0 && d.monthNum === m2)).join(", ") || "không"}.
- Top mã đạt chuẩn A+/A Core từ bộ lọc của khách: IDC (A+, 91đ, Yield 9.4%, trả T1 & T7/8 & T12), NTP (A+, 91đ, Yield 5.7%, trả T1 & T5), TLG (A+, 89đ, Yield 7.5%, trả T6 & T12), QNS (A, 84đ, Yield 9.3%, trả T1, T4 & T8), VNM (A+, đang giữ), DPM (A, đang giữ).
      `.trim();
}
function renderAiChatMessages() {
  const containers = [
    document.getElementById("advisor-chat-messages"),
    document.getElementById("floating-chat-messages")
  ].filter(Boolean);
  const html = aiChatHistory.map((msg) => {
    if (msg.role === "user") {
      return `
            <div class="flex justify-end">
              <div class="max-w-[85%] rounded-2xl rounded-tr-sm px-3.5 py-2.5 bg-emerald-600 text-white shadow-sm leading-relaxed">
                ${formatChatMarkdown(msg.text)}
              </div>
            </div>
          `;
    }
    const sourcesHtml = msg.sources && msg.sources.length > 0 ? `
          <div class="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 flex flex-wrap items-center gap-1.5">
            <span class="text-[10px] font-semibold text-slate-400">Nguồn mới nhất:</span>
            ${msg.sources.slice(0, 3).map((s) => `
              <a href="${s.uri}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-medium hover:underline max-w-[180px] truncate">
                <span>${s.title}</span>
              </a>
            `).join("")}
          </div>
        ` : "";
    return `
          <div class="flex items-start gap-2">
            <div class="w-6 h-6 rounded-lg bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 flex items-center justify-center shrink-0 mt-0.5 font-bold text-[10px]">AI</div>
            <div class="max-w-[88%] rounded-2xl rounded-tl-sm px-3.5 py-2.5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-700 shadow-sm leading-relaxed">
              <div>${formatChatMarkdown(msg.text)}</div>
              ${sourcesHtml}
              ${insightBtn(msg)}
            </div>
          </div>
        `;
  }).join("") + (isAiChatLoading ? `
        <div class="flex items-center gap-2 text-xs text-slate-400 italic pl-1">
          <span class="w-2 h-2 rounded-full bg-emerald-500 animate-bounce"></span>
          <span>AI đang tra cứu thị trường mới nhất & phân tích danh mục...</span>
        </div>
      ` : "");
  containers.forEach((c) => {
    c.innerHTML = html;
    c.scrollTop = c.scrollHeight;
  });
}
window.toggleFloatingAiChat = function toggleFloatingAiChat() {
  const drawer = document.getElementById("floating-ai-drawer");
  if (!drawer) return;
  drawer.classList.toggle("hidden");
  if (!drawer.classList.contains("hidden")) {
    renderAiChatMessages();
    document.getElementById("floating-chat-input")?.focus();
  }
  safeCreateIcons();
};
window.clearAiChatHistory = function clearAiChatHistory() {
  aiChatHistory = [
    {
      role: "assistant",
      text: "Đã làm mới cuộc trò chuyện! Mình đã kết nối Google Search thời gian thực cùng dữ liệu danh mục mới nhất của bạn. Bạn cần tư vấn khoản đầu tư nào?"
    }
  ];
  renderAiChatMessages();
};
window.sendQuickAiPrompt = function sendQuickAiPrompt(promptText) {
  sendMessageToGeminiAdvisor(promptText);
};
window.handleAiChatSubmit = function handleAiChatSubmit(e, inputId) {
  e.preventDefault();
  const input = document.getElementById(inputId);
  const text = (input?.value || "").trim();
  if (!text || isAiChatLoading) return;
  input.value = "";
  sendMessageToGeminiAdvisor(text);
};
async function callGeminiWithRetry(payload, maxRetries = 3) {
  const apiKey = appData.ai && appData.ai.key || "";
  if (!apiKey) throw new Error('Chưa nhập Gemini API key — điền ở khung "Cài đặt" phía trên ô chat');
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${appData.ai && appData.ai.model || "gemini-3-flash-preview"}:generateContent?key=${apiKey}`;
  let delay = 1e3;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (response.ok) {
      return await response.json();
    }
    if ((response.status === 429 || response.status >= 500) && attempt < maxRetries) {
      await new Promise((r) => setTimeout(r, delay));
      delay *= 2;
      continue;
    }
    const errBody = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status}: ${errBody}`);
  }
}
const ITEMS = [["cash", "Tiền mặt", "#2563eb"], ["gold", "Vàng", "#3b82f6"], ["insurance", "Bảo hiểm", "#60a5fa"], ["savings", "Tiết kiệm", "#f59e0b"], ["bonds", "Trái phiếu", "#fbbf24"], ["stocks", "Cổ phiếu", "#10b981"], ["fundTcbs", "CCQ TCBS", "#34d399"], ["fundTopi", "CCQ Topi", "#6ee7b7"], ["crypto", "Crypto", "#f43f5e"]];
const $ = (id) => document.getElementById(id);
const numVal = (id) => Number(($(id).value || "").replace(/\D/g, "")) || 0;
document.addEventListener("input", (e) => {
  if (e.target.dataset && e.target.dataset.money !== void 0) {
    const d = e.target.value.replace(/\D/g, "");
    e.target.value = d ? Number(d).toLocaleString("vi-VN") : "";
  }
});
const _openEdit = window.openEditSnapshotModal;
window.openEditSnapshotModal = function() {
  _openEdit();
  document.querySelectorAll("[data-money]").forEach((i) => i.dispatchEvent(new Event("input", { bubbles: true })));
};
window.fillStocksFromPortfolio = function() {
  const v = appData.openPositions.reduce((s, p) => s + (p.qty + (p.divQty || 0)) * p.marketPrice, 0);
  $("inp-stocks").value = Math.round(v);
  $("inp-stocks").dispatchEvent(new Event("input", { bubbles: true }));
};
function stripSecrets(d) {
  const c = JSON.parse(JSON.stringify(d));
  delete c.ai;
  delete c.sync;
  return c;
}
window.addMonth = async function() {
  const d = /* @__PURE__ */ new Date();
  const def = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  const rawId = await showPwaPromptModal({ title: "Thêm kỳ theo dõi mới", label: "Nhập tháng cần thêm (định dạng YYYY-MM):", defaultValue: def, placeholder: "2026-12" });
  const id = (rawId || "").trim();
  if (!id) return;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(id)) return showToast("Sai định dạng, ví dụ 2026-12", "error");
  if (!appData.monthlyAssets.some((m) => m.id === id)) {
    const prev = appData.monthlyAssets.filter((m) => m.id < id).pop() || appData.monthlyAssets[appData.monthlyAssets.length - 1];
    appData.monthlyAssets.push({ ...prev, id, label: "Tháng " + id.slice(5) + "/" + id.slice(0, 4), note: "" });
    appData.monthlyAssets.sort((a, b) => a.id < b.id ? -1 : 1);
  }
  appData.selectedMonthId = id;
  saveData();
  initMonthSelector();
  renderPyramidSection();
  renderNetWorthTrendChart();
  openEditSnapshotModal();
};
window.deleteMonth = async function() {
  if (appData.monthlyAssets.length < 2) return showToast("Cần giữ lại ít nhất 1 tháng", "error");
  const s = getCurrentSnapshot();
  if (!await showPwaConfirmModal({ title: "Xóa tháng đang chọn", message: 'Xóa toàn bộ số dư của "' + s.label + '"?', danger: true, confirmText: "Xóa tháng" })) return;
  appData.monthlyAssets = appData.monthlyAssets.filter((m) => m.id !== s.id);
  appData.selectedMonthId = appData.monthlyAssets[appData.monthlyAssets.length - 1].id;
  saveData();
  initMonthSelector();
  renderPyramidSection();
  renderNetWorthTrendChart();
};
const _renderTrend = renderNetWorthTrendChart;
renderNetWorthTrendChart = function() {
  _renderTrend();
  renderShiftReport();
};
function renderShiftReport() {
  const ms = appData.monthlyAssets;
  const dark = document.documentElement.classList.contains("dark");
  const tc = dark ? "#94a3b8" : "#64748b";
  const ctx = $("shift-chart");
  if (ctx) {
    if (charts.shift) charts.shift.destroy();
    charts.shift = new Chart(ctx, {
      type: "line",
      data: {
        labels: ms.map((m) => m.label.replace(" (Hiện tại)", "")),
        datasets: ITEMS.map(([k, n, c]) => ({ label: n, data: ms.map((m) => +((m[k] || 0) / 1e6).toFixed(1)), borderColor: c, backgroundColor: c + "cc", fill: true, tension: 0.25, pointRadius: 2, borderWidth: 1.5 }))
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { grid: { display: false }, ticks: { color: tc, font: { size: 11 } } },
          y: { stacked: true, grid: { color: "rgba(148,163,184,.18)" }, ticks: { color: tc, font: { size: 11 }, callback: (v) => v + " tr" } }
        },
        plugins: { legend: { labels: { color: tc, boxWidth: 12, font: { size: 11 } } }, tooltip: { callbacks: { label: (c) => c.dataset.label + ": " + c.parsed.y + " tr" } } }
      }
    });
  }
  const tb = $("shift-tbody");
  if (!tb) return;
  tb.innerHTML = ms.map((m, i) => {
    const t = calculatePyramidMetrics(m).total;
    const p = i ? calculatePyramidMetrics(ms[i - 1]).total : null;
    const d = p == null ? null : t - p;
    const col = d == null ? "" : d >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400";
    let mv = "—";
    if (i) {
      const top = ITEMS.map(([k, n]) => [n, (m[k] || 0) - (ms[i - 1][k] || 0)]).filter((x) => x[1]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 3);
      if (top.length) mv = top.map(([n, v]) => `${n} <b class="${v > 0 ? "text-emerald-600 dark:text-emerald-400" : "text-rose-600 dark:text-rose-400"}">${v > 0 ? "+" : ""}${formatShortVND(v)}</b>`).join(" • ");
    }
    return `<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"><td class="py-2.5 px-2 font-semibold">${m.label}</td><td class="num py-2.5 px-2 text-right font-semibold">${formatVND(t)}</td><td class="num py-2.5 px-2 text-right font-bold ${col}">${d == null ? "—" : (d >= 0 ? "+" : "") + formatShortVND(d)}</td><td class="num py-2.5 px-2 text-right ${col}">${p > 0 ? (d >= 0 ? "+" : "") + (d / p * 100).toFixed(1) + "%" : "—"}</td><td class="py-2.5 px-2 text-[11px] text-slate-500 dark:text-slate-400">${mv}</td></tr>`;
  }).join("");
}
window.saveAiSettings = function() {
  appData.ai.key = $("ai-key").value.trim();
  appData.ai.model = $("ai-model").value.trim() || "gemini-3-flash-preview";
  saveData(appData.ai.backupToSheet === false);
  updateAiSheetBackupStatus();
};
window.loadGeminiModels = async function() {
  saveAiSettings();
  if (!appData.ai.key) return showToast("Nhập Gemini API key trước đã", "error");
  try {
    const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=" + appData.ai.key);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error && j.error.message || r.status);
    const ms = (j.models || []).filter((m) => /gemini/.test(m.name) && (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace("models/", "")).sort().reverse();
    $("ai-model-list").innerHTML = ms.map((n) => `<option value="${n}">`).join("");
    $("ai-model").focus();
    showToast("Key hợp lệ — có " + ms.length + " model Gemini. Bấm vào ô Model để chọn bản mới nhất.", "info");
  } catch (e) {
    showToast("Lỗi: " + e.message, "error");
  }
};
const _ctx0 = buildPortfolioContextSummary;
buildPortfolioContextSummary = function() {
  const h = appData.monthlyAssets.map((m) => `- ${m.label}: tổng ${formatShortVND(calculatePyramidMetrics(m).total)} | ${ITEMS.map(([k, n]) => n + " " + formatShortVND(m[k] || 0)).join(", ")}${m.note ? " | " + m.note : ""}`).join("\n");
  const pe = appData.priceEngine || {};
  return _ctx0() + "\n\n4. Lịch sử tài sản theo tháng (dùng để phân tích chuyển dịch):\n" + h + "\n\n5. Giá cổ phiếu cập nhật lần cuối: " + (pe.lastUpdated || "chưa đồng bộ") + " (nguồn: " + [...new Set(appData.openPositions.map((p) => p.priceSource))].join(", ") + ").";
};
const _renderChat = renderAiChatMessages;
renderAiChatMessages = function() {
  _renderChat();
  try {
    localStorage.setItem("devic_chat_v1", JSON.stringify(aiChatHistory.slice(-40)));
    void persistOfflineState(appData, aiChatHistory);
  } catch (e) {
  }
};
function formatChatMarkdown(text) {
  return (text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/^#{1,4}\s*(.+)$/gm, '<strong class="font-bold">$1</strong>').replace(/^\s*[\*\-]\s+(.+)$/gm, "• $1").replace(/\*\*(.+?)\*\*/g, '<strong class="font-bold">$1</strong>').replace(/`([^`]+)`/g, '<code class="px-1 py-0.5 rounded bg-black/10 dark:bg-white/10 font-mono text-[11px]">$1</code>').replace(/\n/g, "<br>");
}
const GAS_CODE = `const TOKEN = 'DOI-MAT-KHAU-NAY';
function out(o){return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);}
function doGet(){return out({ok:true,msg:'DEVIC sync dang chay'});}
function doPost(e){
  try{
    var b=JSON.parse(e.postData.contents);
    if(b.token!==TOKEN) return out({ok:false,error:'Sai token'});
    var ss=SpreadsheetApp.getActiveSpreadsheet();
    if(b.action==='push'){save_(ss,b.state);return out({ok:true});}
    if(b.action==='pull'){return out({ok:true,state:load_(ss)});}
    if(b.action==='prices'){return out({ok:true,prices:prices_(b.tickers)});}
    return out({ok:false,error:'Action la'});
  }catch(err){return out({ok:false,error:String(err)});}
}
function sh_(ss,n){return ss.getSheetByName(n)||ss.insertSheet(n);}
function save_(ss,s){
  var j=JSON.stringify(s),rows=[];
  for(var i=0;i<j.length;i+=40000)rows.push([j.substr(i,40000)]);
  var t=sh_(ss,'DEVIC_STATE');t.clear();t.getRange(1,1,rows.length,1).setValues(rows);
  var K=['cash','gold','insurance','savings','bonds','stocks','fundTcbs','fundTopi','crypto'];
  var m=sh_(ss,'DEVIC_TaiSan_Thang');m.clear();
  var a=[['Thang','Nhan'].concat(K,['Ghi chu'])];
  s.monthlyAssets.forEach(function(x){a.push(["'"+x.id,x.label].concat(K.map(function(k){return x[k]||0;}),[x.note||'']));});
  m.getRange(1,1,a.length,a[0].length).setValues(a);
  var p=sh_(ss,'DEVIC_CoPhieu');p.clear();
  var b=[['Ma','San','Nganh','KL goc','CP co tuc','Gia von','Gia TT','Nguon gia']];
  s.openPositions.forEach(function(x){b.push([x.ticker,x.broker,x.sector,x.qty,x.divQty||0,x.avgCost,x.marketPrice,x.priceSource||'']);});
  p.getRange(1,1,b.length,8).setValues(b);
}
function load_(ss){
  var t=ss.getSheetByName('DEVIC_STATE');
  if(!t||t.getLastRow()<1)return null;
  return JSON.parse(t.getRange(1,1,t.getLastRow(),1).getValues().map(function(r){return r[0];}).join(''));
}
function prices_(tk){
  var o={};
  try{JSON.parse(UrlFetchApp.fetch('https://bgapidatafeed.vps.com.vn/getliststockdata/'+tk.join(',')).getContentText()).forEach(function(x){var v=x.lastPrice||x.r;if(v)o[x.sym]=v;});}catch(e){}
  tk.forEach(function(t){if(o[t])return;try{o[t]=JSON.parse(UrlFetchApp.fetch('https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date&size=1&q=code:'+t).getContentText()).data[0].close;}catch(e){}});
  return o;
}`;
let syncEngine = null;
function setSyncStatus(msg, kind) {
  const el = $("sync-status");
  if (!el) return;
  el.textContent = msg;
  el.className = "text-xs font-semibold " + (kind === "ok" ? "text-emerald-600 dark:text-emerald-400" : kind === "err" ? "text-rose-600 dark:text-rose-400" : "text-slate-500");
}
function updateSyncStatusBar(snapshot) {
  const dot = $("pwa-sync-dot");
  const label = $("pwa-sync-label");
  const tabStatus = $("sync-status");
  const colorMap = {
    online: "bg-emerald-500",
    synced: "bg-emerald-500",
    syncing: "bg-amber-500 animate-ping",
    pending: "bg-amber-500",
    offline: "bg-slate-400",
    failed: "bg-rose-500",
    conflict: "bg-rose-600 animate-pulse"
  };
  if (dot) dot.className = "w-2 h-2 rounded-full shrink-0 " + (colorMap[snapshot.status] || "bg-slate-400");
  if (label) label.textContent = snapshot.message;
  if (tabStatus) {
    const kind = snapshot.status === "synced" || snapshot.status === "online" ? "ok" : snapshot.status === "failed" || snapshot.status === "conflict" ? "err" : "info";
    setSyncStatus(snapshot.message, kind);
  }
}
async function syncCall(body) {
  const s = appData.sync;
  if (!s.url) throw new Error("Chưa có URL Apps Script");
  const r = await fetch(s.url, { method: "POST", body: JSON.stringify({ token: s.token, ...body }) });
  return r.json();
}
window.saveSyncSettings = function() {
  appData.sync.url = $("sync-url").value.trim();
  appData.sync.token = $("sync-token").value.trim();
  appData.sync.auto = $("sync-auto").checked;
  saveData(true);
  if (syncEngine) updateSyncStatusBar(syncEngine.getStatusSnapshot());
  updateAiSheetBackupStatus();
};
window.connectSheet = function() {
  saveSyncSettings();
  pullFromSheet(false);
};
window.pushToSheet = async function(silent) {
  if (!appData.sync || !appData.sync.url) {
    if (!silent) showToast("Chưa nhập URL Google Apps Script ở tab Dữ Liệu", "error");
    return;
  }
  if (!syncEngine) return;
  await syncEngine.enqueuePush(appData);
  const ok = await syncEngine.processQueue(!!silent);
  if (ok && !silent) showToast("Đã đẩy dữ liệu lên Google Sheet");
};
window.pullFromSheet = async function(auto) {
  if (!syncEngine) return;
  await syncEngine.pullNow(!auto);
};
window.syncNowSmart = async function() {
  if (!syncEngine) return;
  if (!navigator.onLine) {
    showToast("Đang Offline — dữ liệu vẫn lưu an toàn trong IndexedDB và sẽ tự đồng bộ khi có mạng.", "info");
    return;
  }
  if (!appData.sync || !appData.sync.url) {
    switchTab("data");
    showToast("Hãy cấu hình URL Apps Script ở tab Dữ Liệu để đồng bộ Google Sheet.", "info");
    return;
  }
  const pending = await syncEngine.refreshPendingCount();
  if (pending > 0) {
    const ok = await syncEngine.processQueue(false);
    if (ok) showToast("Đã đồng bộ toàn bộ thay đổi offline lên Google Sheet!");
  } else {
    await syncEngine.pullNow(true);
  }
};
window.copyGasCode = function() {
  navigator.clipboard.writeText(GAS_CODE).then(() => showToast("Đã copy code Apps Script"));
};
const PRICE_SOURCES = [
  { name: "VPS", batch: true, url: (t) => "https://bgapidatafeed.vps.com.vn/getliststockdata/" + t.join(","), parse: (j) => Object.fromEntries((Array.isArray(j) ? j : []).map((x) => [x.sym, x.lastPrice || x.r])) },
  { name: "TCBS", url: (t) => `https://apipubaws.tcbs.com.vn/stock-insight/v1/intraday/${t}/his/paging?page=0&size=1&headIndex=-1`, parse: (j, t) => ({ [t]: j && j.data && j.data[0] && j.data[0].p }) },
  { name: "VNDirect", url: (t) => `https://api-finfo.vndirect.com.vn/v4/stock_prices?sort=date&size=1&q=code:${t}`, parse: (j, t) => ({ [t]: j && j.data && j.data[0] && j.data[0].close }) }
];
async function fetchJson(url, proxy) {
  const c = new AbortController(), to = setTimeout(() => c.abort(), 7e3);
  try {
    const r = await fetch(proxy ? proxy + encodeURIComponent(url) : url, { signal: c.signal });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return await r.json();
  } finally {
    clearTimeout(to);
  }
}
async function pricesFromGemini(tk) {
  const r = await callGeminiWithRetry({ contents: [{ role: "user", parts: [{ text: "Dùng Google Search tra giá khớp gần nhất (VNĐ) của các mã cổ phiếu Việt Nam: " + tk.join(", ") + '. Chỉ trả về JSON dạng {"HPG":28200}, không giải thích.' }] }], tools: [{ google_search: {} }] }, 1);
  const t = r && r.candidates && r.candidates[0].content.parts.map((p) => p.text || "").join("") || "";
  const m = t.match(/\{[\s\S]*\}/);
  return m ? JSON.parse(m[0]) : {};
}
window.fetchAutoStockPrices = async function(silent = false) {
  if (isFetchingPrices) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    updatePriceStatusBadge("idle", "Offline • Đang dùng giá đã lưu");
    if (!silent) showToast("Đang Offline — dùng giá cổ phiếu đã lưu trong máy.", "info");
    return;
  }
  isFetchingPrices = true;
  const spins = ["header-price-spin-icon", "main-price-spin-icon"].map($);
  spins.forEach((s) => s && s.classList.add("animate-spin"));
  updatePriceStatusBadge("loading", "Đang đồng bộ giá...");
  const cfg = appData.priceEngine, tk = appData.openPositions.map((p) => p.ticker), got = {}, log = [];
  const need = () => tk.filter((t) => !got[t]);
  const take = (src, map) => {
    let n = 0;
    tk.forEach((t) => {
      if (got[t]) return;
      const v = normalizeVNStockPrice(map && map[t]);
      if (v) {
        got[t] = { v, src };
        n++;
      }
    });
    log.push(src + (n ? " ✓" + n : " ✗"));
  };
  try {
    if (cfg.enableApi) {
      for (const s of PRICE_SOURCES) {
        if (!need().length) break;
        try {
          if (s.batch) take(s.name, s.parse(await fetchJson(s.url(need()), cfg.corsProxy)));
          else {
            const m = {};
            await Promise.all(need().map(async (t) => {
              try {
                Object.assign(m, s.parse(await fetchJson(s.url(t), cfg.corsProxy), t));
              } catch (e) {
              }
            }));
            take(s.name, m);
          }
        } catch (e) {
          log.push(s.name + " ✗");
        }
      }
    }
    if (need().length && appData.sync.url) {
      try {
        const r = await syncCall({ action: "prices", tickers: need() });
        take("Apps Script", r.prices);
      } catch (e) {
        log.push("Apps Script ✗");
      }
    }
    if (need().length && cfg.enableFeed && cfg.feedUrl) {
      try {
        take("Sheet/Feed", await fetchFromCustomFeed(cfg.feedUrl));
      } catch (e) {
        log.push("Feed ✗");
      }
    }
    if (need().length && appData.ai.key && !silent) {
      try {
        take("Gemini Search", await pricesFromGemini(need()));
      } catch (e) {
        log.push("Gemini ✗");
      }
    }
    appData.openPositions.forEach((p) => {
      const g = got[p.ticker];
      if (g) {
        p.marketPrice = g.v;
        p.priceSource = g.src;
      }
    });
    const n = Object.keys(got).length;
    const now = /* @__PURE__ */ new Date();
    cfg.lastUpdated = now.toLocaleTimeString("vi-VN") + " " + now.toLocaleDateString("vi-VN");
    cfg.status = n === tk.length ? "success" : n ? "warn" : "error";
    cfg.statusMessage = `${n}/${tk.length} mã • ${log.join(" · ")}`;
    saveData();
    syncPriceConfigToUI();
    renderStocksSection();
    if (!silent) n ? showToast(`Đã cập nhật giá ${n}/${tk.length} mã (${log.join(" · ")})`, n === tk.length ? "success" : "info") : showToast("Không nguồn nào trả giá (thường do trình duyệt chặn CORS). Kết nối Apps Script ở tab Dữ Liệu để lấy giá phía server.", "error");
  } finally {
    isFetchingPrices = false;
    spins.forEach((s) => s && s.classList.remove("animate-spin"));
  }
};
function countConfiguredAiKeys() {
  let count = appData.ai && appData.ai.key && appData.ai.key.trim() ? 1 : 0;
  const others = appData.ai && appData.ai.others || {};
  Object.values(others).forEach((cfg) => {
    if (cfg && cfg.key && cfg.key.trim()) count++;
  });
  return count;
}
function updateAiSheetBackupStatus() {
  const el = $("ai-sheet-backup-status");
  const cb = $("ai-backup-sheet");
  const enabled = !appData.ai || appData.ai.backupToSheet !== false;
  if (cb) cb.checked = enabled;
  if (!el) return;
  const count = countConfiguredAiKeys();
  const hasSheet = !!(appData.sync && appData.sync.url);
  if (!enabled) {
    el.textContent = "Đang tắt sao lưu lên Google Sheet — API key chỉ lưu cục bộ trên máy này.";
    return;
  }
  if (!hasSheet) {
    el.textContent = `Đã bật sao lưu (${count} API key). Hãy gắn URL Google Apps Script ở tab Dữ Liệu để đẩy lên Sheet.`;
    return;
  }
  el.textContent = `Đang bật sao lưu (${count} API key đã sẵn sàng đồng bộ vào tab DEVIC_STATE).`;
}
window.backupAiKeysToSheetNow = async function() {
  appData.ai.key = ($("ai-key") ? $("ai-key").value.trim() : appData.ai.key) || "";
  appData.ai.model = ($("ai-model") ? $("ai-model").value.trim() : "") || appData.ai.model || "gemini-3-flash-preview";
  document.querySelectorAll("#ai-others input").forEach((i) => {
    const [id, f] = i.dataset.ai.split(".");
    aiCfg(id)[f] = i.value.trim();
  });
  if ($("ai-primary")) appData.ai.primary = $("ai-primary").value;
  appData.ai.backupToSheet = true;
  if ($("ai-backup-sheet")) $("ai-backup-sheet").checked = true;
  saveData(false);
  updateAiSheetBackupStatus();
  if (!appData.sync || !appData.sync.url) {
    switchTab("data");
    showToast("Hãy dán URL Apps Script ở tab Dữ Liệu để sao lưu API key lên Google Sheet.", "info");
    return;
  }
  if (!navigator.onLine) {
    showToast("Đang Offline — API key đã xếp hàng chờ và sẽ tự sao lưu lên Google Sheet khi có mạng.", "info");
    return;
  }
  await pushToSheet(false);
};
function initExtras() {
  $("ai-key").value = appData.ai.key || "";
  $("ai-model").value = appData.ai.model || "";
  $("sync-url").value = appData.sync.url || "";
  $("sync-token").value = appData.sync.token || "";
  $("sync-auto").checked = appData.sync.auto !== false;
  $("gas-code").textContent = GAS_CODE;
  updateAiSheetBackupStatus();
}
const AI_OTHERS = [
  { id: "openai", name: "ChatGPT (OpenAI)", base: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { id: "anthropic", name: "Claude (Anthropic)", model: "claude-sonnet-5-5" },
  { id: "deepseek", name: "DeepSeek", base: "https://api.deepseek.com", model: "deepseek-chat" },
  { id: "groq", name: "Groq (free)", base: "https://api.groq.com/openai/v1", model: "" },
  { id: "cerebras", name: "Cerebras (free)", base: "https://api.cerebras.ai/v1", model: "" },
  { id: "openrouter", name: "OpenRouter (free)", base: "https://openrouter.ai/api/v1", model: "" },
  { id: "mistral", name: "Mistral (free)", base: "https://api.mistral.ai/v1", model: "" },
  { id: "nvidia", name: "NVIDIA NIM (free)", base: "https://integrate.api.nvidia.com/v1", model: "" },
  { id: "xai", name: "Grok (xAI)", base: "https://api.x.ai/v1", model: "" },
  { id: "together", name: "Together AI", base: "https://api.together.xyz/v1", model: "" },
  { id: "custom", name: "Khác 1 (OpenAI-compatible)", base: "", model: "", custom: true },
  { id: "custom2", name: "Khác 2 (OpenAI-compatible)", base: "", model: "", custom: true },
  { id: "custom3", name: "Khác 3 (OpenAI-compatible)", base: "", model: "", custom: true }
];
function aiCfg(id) {
  const a = appData.ai;
  a.others = a.others || {};
  return a.others[id] = a.others[id] || {};
}
function renderOtherAi() {
  const box = $("ai-others");
  if (!box) return;
  const cls = "px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700";
  box.innerHTML = AI_OTHERS.map((p) => {
    const c = aiCfg(p.id);
    return `<div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"><span class="sm:col-span-3 font-semibold">${p.name}</span><input type="password" data-ai="${p.id}.key" value="${c.key || ""}" placeholder="API key" class="sm:col-span-4 ${cls}" />${p.custom ? `<input data-ai="${p.id}.base" value="${c.base || ""}" placeholder="Base URL (vd https://api.groq.com/openai/v1)" class="sm:col-span-3 ${cls}" />` : ""}<input data-ai="${p.id}.model" list="ai-ml-${p.id}" onfocus="this.dataset.v=this.value;this.value=''" onblur="if(!this.value)this.value=this.dataset.v||''" value="${c.model || ""}" placeholder="Model (${p.model ? "mặc định " + p.model : "bấm Test để tự tìm"})" class="${p.custom ? "sm:col-span-2" : "sm:col-span-5"} ${cls}" /><datalist id="ai-ml-${p.id}">${(AI_MODELS[p.id] || []).map((m) => `<option value="${m}">`).join("")}</datalist><div class="sm:col-span-12 flex items-center gap-2"><button type="button" onclick="testProvider('${p.id}')" class="px-3 py-1 rounded-lg font-semibold bg-slate-800 dark:bg-slate-700 text-white">Test</button><span id="ai-test-${p.id}" class="text-[11px] text-slate-400">Chưa test</span></div></div>`;
  }).join("");
  box.querySelectorAll("input").forEach((i) => i.onchange = () => {
    saveOtherAi();
    if (/\.key$/.test(i.dataset.ai) && i.value.trim()) testProvider(i.dataset.ai.split(".")[0]);
  });
  $("ai-primary").innerHTML = '<option value="gemini">Gemini</option>' + AI_OTHERS.map((p) => `<option value="${p.id}">${p.name}</option>`).join("");
  $("ai-primary").value = appData.ai.primary || "gemini";
  updateAiSheetBackupStatus();
}
window.saveOtherAi = function() {
  document.querySelectorAll("#ai-others input").forEach((i) => {
    const [id, f] = i.dataset.ai.split(".");
    aiCfg(id)[f] = i.value.trim();
  });
  if ($("ai-primary")) appData.ai.primary = $("ai-primary").value;
  const cb = $("ai-backup-sheet");
  if (cb) appData.ai.backupToSheet = cb.checked;
  saveData(appData.ai.backupToSheet === false);
  updateAiSheetBackupStatus();
};
function aiChain() {
  const ids = ["gemini", ...AI_OTHERS.map((x) => x.id)], p = appData.ai.primary || "gemini";
  return [p, ...ids.filter((x) => x !== p)].filter((id) => id === "gemini" ? !!appData.ai.key : !!(aiCfg(id).key && (!(AI_OTHERS.find((x) => x.id === id) || {}).custom || aiCfg(id).base)));
}
async function callProvider(id, system, msgs, retries, modelOverride) {
  if (id === "gemini") {
    if (modelOverride) appData.ai.model = modelOverride;
    const r2 = await callGeminiWithRetry({ contents: msgs.map((m) => ({ role: m.role === "user" ? "user" : "model", parts: [{ text: m.text }] })), tools: modelOverride ? void 0 : [{ google_search: {} }], systemInstruction: { parts: [{ text: system }] } }, retries);
    const c2 = r2 && r2.candidates && r2.candidates[0], g = c2 && c2.groundingMetadata;
    const ch = g && (g.groundingChunks || g.groundingAttributions) || [];
    return { name: "Gemini", text: c2 && c2.content && c2.content.parts.map((p) => p.text).filter(Boolean).join("\n"), sources: ch.map((x) => ({ uri: x.web && x.web.uri, title: x.web && x.web.title })).filter((s) => s.uri && s.title) };
  }
  const meta = AI_OTHERS.find((x) => x.id === id), c = aiCfg(id), model = modelOverride || c.model || meta.model;
  if (!model) throw new Error("chưa nhập tên model (copy từ trang model của " + meta.name + ")");
  const chat = msgs.map((m) => ({ role: m.role, content: m.text }));
  if (id === "anthropic") {
    const r2 = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "content-type": "application/json", "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" }, body: JSON.stringify({ model, max_tokens: 2048, system, messages: chat }) });
    const j2 = await r2.json();
    if (!r2.ok) throw new Error("HTTP " + r2.status + " " + (j2.error && j2.error.message || ""));
    return { name: meta.name, text: j2.content.map((x) => x.text || "").join("") };
  }
  const r = await fetch((c.base || meta.base).replace(/\/$/, "") + "/chat/completions", { method: "POST", headers: { "content-type": "application/json", Authorization: "Bearer " + c.key }, body: JSON.stringify({ model, messages: [{ role: "system", content: system }, ...chat] }) });
  const j = await r.json();
  if (!r.ok) throw new Error("HTTP " + r.status + " " + (j.error && j.error.message || ""));
  return { name: meta.name, text: j.choices[0].message.content };
}
async function sendMessageToGeminiAdvisor(userText) {
  if (isAiChatLoading) return;
  aiChatHistory.push({ role: "user", text: userText });
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    aiChatHistory.push({ role: "assistant", isError: true, text: "Ứng dụng đang ở chế độ Offline nên chưa thể gọi AI trực tuyến. Mọi dữ liệu tài sản, giao dịch và cổ tức bạn nhập vẫn được lưu an toàn trong IndexedDB." });
    renderAiChatMessages();
    return;
  }
  isAiChatLoading = true;
  renderAiChatMessages();
  const today = (/* @__PURE__ */ new Date()).toLocaleDateString("vi-VN", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
  const system = `Bạn là Cố Vấn Tài Chính Cá Nhân & Quản Lý Danh Mục chuyên sâu của DEVIC Wealth tại Việt Nam. Hôm nay: ${today}.

Dữ liệu thực tế của khách:
${buildPortfolioContextSummary()}

Nguyên tắc: trả lời trực diện, đúng trọng tâm; tính cụ thể số tiền VNĐ cho từng lớp tài sản/mã dựa trên tỷ trọng hiện tại; đối chiếu Tháp tài sản 4 tầng; ưu tiên mã cổ tức A+/A Core (QNS, IDC, TLG, NTP) để lấp tháng trống (T1, T4). Nếu có công cụ tìm kiếm thì tra thị trường mới nhất; nếu không, nói rõ số liệu thị trường lấy từ dữ liệu trong app và có thể đã cũ. Không hứa hẹn lợi nhuận.`;
  const msgs = aiChatHistory.slice(-10).filter((m) => !m.isError);
  while (msgs.length && msgs[0].role !== "user") msgs.shift();
  const chain = aiChain(), fails = [];
  try {
    if (!chain.length) throw new Error('Chưa có API key nào — điền ít nhất 1 AI trong khung "Cài đặt" phía trên ô chat.');
    for (const id of chain) {
      try {
        const r = await callProvider(id, system, msgs, chain.length > 1 ? 0 : 3);
        if (!r.text) throw new Error("phản hồi rỗng");
        aiChatHistory.push({ role: "assistant", text: r.text + (fails.length ? `

🔁 Trả lời bởi ${r.name} (${fails.join("; ")})` : ""), sources: r.sources });
        return;
      } catch (e) {
        fails.push(((AI_OTHERS.find((x) => x.id === id) || {}).name || "Gemini") + ": " + String(e.message).slice(0, 80));
      }
    }
    throw new Error("Tất cả AI đều lỗi → " + fails.join(" | "));
  } catch (err) {
    aiChatHistory.push({ role: "assistant", isError: true, text: "Không gọi được AI: " + err.message });
  } finally {
    isAiChatLoading = false;
    renderAiChatMessages();
  }
}
const AI_MODELS = {};
const errText = (e) => e instanceof TypeError ? "Không kết nối được (trình duyệt chặn CORS hoặc mất mạng)" : String(e.message || e).slice(0, 160);
const errMsg = (x) => x && typeof x === "object" ? x.message || JSON.stringify(x) : x || "";
async function listModels(id) {
  const c = aiCfg(id), meta = AI_OTHERS.find((x) => x.id === id);
  const r = id === "anthropic" ? await fetch("https://api.anthropic.com/v1/models?limit=100", { headers: { "x-api-key": c.key, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" } }) : await fetch((c.base || meta.base).replace(/\/$/, "") + "/models", { headers: { Authorization: "Bearer " + c.key } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("HTTP " + r.status + " " + errMsg(j.error));
  return (j.data || j.models || []).map((m) => m.id || m.name).filter(Boolean);
}
async function geminiModelIds() {
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=" + appData.ai.key);
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error("HTTP " + r.status + " " + errMsg(j.error));
  return (j.models || []).filter((m) => /gemini/.test(m.name) && (m.supportedGenerationMethods || []).includes("generateContent")).map((m) => m.name.replace("models/", "")).sort().reverse();
}
function pickCandidates(id, ids) {
  const bad = /embed|whisper|tts|guard|moderation|image|rerank|audio|dall|transcribe|safety|reward|ocr|vision-preview/i;
  let l = ids.filter((m) => !bad.test(m));
  if (id === "openrouter") l = l.filter((m) => /:free$/.test(m));
  const pref = (m) => /llama-3|gpt-oss|qwen|mistral|gemma|deepseek|claude|grok|nemotron/i.test(m) ? 1 : 0;
  return l.sort((a, b) => pref(b) - pref(a)).slice(0, 5);
}
window.testProvider = async function(id) {
  const out = $("ai-test-" + id);
  const set = (t, ok) => {
    out.textContent = t;
    out.className = "text-[11px] font-semibold " + (ok === true ? "text-emerald-600 dark:text-emerald-400" : ok === false ? "text-rose-600 dark:text-rose-400" : "text-slate-500");
  };
  const meta = AI_OTHERS.find((x) => x.id === id);
  id === "gemini" ? saveAiSettings() : saveOtherAi();
  const c = id === "gemini" ? appData.ai : aiCfg(id);
  if (!c.key) return set("Chưa nhập API key", false);
  if (meta && meta.custom && !c.base) return set("Chưa nhập Base URL", false);
  set("Đang test...");
  let ids = [], keyOk = false, listErr = null;
  try {
    try {
      ids = id === "gemini" ? await geminiModelIds() : await listModels(id);
      keyOk = true;
    } catch (e) {
      if (id === "gemini" || /HTTP (401|403)/.test(e.message)) throw e;
      listErr = e;
    }
    AI_MODELS[id] = ids;
    const dl = $(id === "gemini" ? "ai-model-list" : "ai-ml-" + id);
    if (dl) dl.innerHTML = ids.map((m) => `<option value="${m}">`).join("");
    const model = id === "gemini" ? appData.ai.model || "gemini-3-flash-preview" : c.model || meta && meta.model;
    const cands = id === "gemini" ? ids.filter((m) => /flash/.test(m) && !/image|tts|live|embed|audio|thinking/.test(m)).slice(0, 4) : pickCandidates(id, ids);
    const tries = [...new Set([model, ...cands].filter(Boolean))];
    if (!tries.length) return set(keyOk ? `Key hợp lệ (${ids.length} model) nhưng chưa chọn được model — bấm vào ô Model để chọn` : "✗ Không lấy được danh sách model: " + (listErr ? errText(listErr) : "trống") + " — thử nhập model thủ công", keyOk ? true : false);
    let last = "";
    for (const m of tries) {
      try {
        const t0 = Date.now();
        const r = await callProvider(id, "Trả lời cực ngắn.", [{ role: "user", text: "Trả lời đúng 1 từ: OK" }], 0, m);
        if (!r.text) throw new Error("phản hồi rỗng");
        if (m !== model) {
          if (id === "gemini") {
            appData.ai.model = m;
            $("ai-model").value = m;
          } else {
            aiCfg(id).model = m;
            const inp = document.querySelector(`[data-ai="${id}.model"]`);
            if (inp) inp.value = m;
          }
          saveData(appData.ai.backupToSheet === false);
        }
        return set(`✓ Dùng được • model ${m} • ${Date.now() - t0}ms`, true);
      } catch (e) {
        last = m + ": " + errText(e);
        if (/HTTP (401|403)/.test(e.message)) break;
      }
    }
    if (id === "gemini") appData.ai.model = model;
    set((/429/.test(last) ? keyOk ? "✗ Key đúng nhưng hết lượt/credit (429) — " : "✗ " : "✗ ") + last, false);
  } catch (e) {
    set("✗ " + (/HTTP (401|403)/.test(e.message) ? "Key sai hoặc không có quyền — " : "") + errText(e), false);
  }
};
window.testAllProviders = async function() {
  for (const id of ["gemini", ...AI_OTHERS.map((x) => x.id)]) {
    const c = id === "gemini" ? appData.ai : aiCfg(id);
    if (c.key) await testProvider(id);
  }
  showToast("Đã test xong các AI có key", "info");
};
const PF = [["goals", "Mục tiêu tài chính"], ["risk", "Khẩu vị rủi ro & ràng buộc"], ["notes", "Ghi chú khác"]];
window.saveProfile = function(manual) {
  appData.profile = appData.profile || {};
  PF.forEach(([k]) => {
    appData.profile[k] = $("pf-" + k).value.trim();
  });
  saveData();
  if (manual) showToast("Đã lưu hồ sơ" + (appData.sync && appData.sync.url ? " và đồng bộ lên Google Sheet" : " (chưa kết nối Sheet nên mới lưu trên máy này)"));
};
function initProfile() {
  const p = appData.profile || {};
  PF.forEach(([k]) => {
    const e = $("pf-" + k);
    if (e) e.value = p[k] || "";
  });
  const d = $("profile-box");
  if (d) d.open = !PF.some(([k]) => p[k]);
}
const _initApp = initApp;
initApp = function() {
  _initApp();
  initProfile();
};
const _ctx1 = buildPortfolioContextSummary;
buildPortfolioContextSummary = function() {
  const p = appData.profile || {};
  const t = PF.filter(([k]) => p[k]).map(([k, n]) => `- ${n}: ${p[k]}`).join("\n");
  return (t ? "HỒ SƠ & MỤC TIÊU CỦA KHÁCH (luôn bám sát khi tư vấn, nhắc lại khi liên quan):\n" + t + "\n\n" : "") + _ctx1();
};
const escHtml = (t) => String(t || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function insightBtn(msg) {
  const i = aiChatHistory.indexOf(msg);
  if (msg.isError || i < 1) return "";
  return msg.saved ? '<div class="mt-2 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">✓ Đã lưu vào luận điểm đầu tư</div>' : `<button type="button" onclick="saveInsight(${i})" class="mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition">+ Lưu vào luận điểm đầu tư</button>`;
}
window.saveInsight = function(i) {
  const msg = aiChatHistory[i];
  if (!msg || msg.saved) return;
  const q = aiChatHistory[i - 1] && aiChatHistory[i - 1].role === "user" ? aiChatHistory[i - 1].text.slice(0, 160) : "";
  const text = msg.text.replace(/\n\n🔁 Trả lời bởi[\s\S]*$/, "").trim();
  appData.profile = appData.profile || {};
  const id = Date.now();
  (appData.profile.insights = appData.profile.insights || []).push({ id, date: (/* @__PURE__ */ new Date()).toISOString().slice(0, 10), q, text });
  msg.saved = true;
  msg.insightId = id;
  saveData();
  renderInsights();
  renderAiChatMessages();
  showToast("Đã lưu luận điểm — AI sẽ dùng làm nền cho các lần tư vấn sau" + (appData.sync && appData.sync.url ? " (và đồng bộ lên Sheet)" : ""));
};
window.editInsight = function(id, el) {
  const x = ((appData.profile || {}).insights || []).find((v) => v.id === id);
  if (x) {
    x.text = el.value.trim();
    saveData();
  }
};
window.deleteInsight = async function(id) {
  if (!await showPwaConfirmModal({ title: "Xóa luận điểm", message: "Xóa luận điểm đầu tư này?", danger: true, confirmText: "Xóa" })) return;
  appData.profile.insights = appData.profile.insights.filter((v) => v.id !== id);
  aiChatHistory.forEach((m) => {
    if (m.insightId === id) {
      m.saved = false;
      delete m.insightId;
    }
  });
  saveData();
  renderInsights();
  renderAiChatMessages();
};
function renderInsights() {
  const list = $("ins-list");
  if (!list) return;
  const arr = appData.profile && appData.profile.insights || [];
  $("ins-count").textContent = arr.length;
  list.innerHTML = arr.slice().reverse().map((x) => `<div class="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"><div class="flex items-start justify-between gap-2 mb-1"><span class="text-[10px] text-slate-400">${x.date}${x.q ? " • Hỏi: " + escHtml(x.q) : ""}</span><button type="button" onclick="deleteInsight(${x.id})" class="text-slate-400 hover:text-rose-600 shrink-0" title="Xóa">✕</button></div><textarea rows="4" onchange="editInsight(${x.id}, this)" class="w-full px-2 py-1.5 rounded-md bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-normal">${escHtml(x.text)}</textarea></div>`).join("") || '<p class="text-[11px] text-slate-400">Chưa có. Bấm "+ Lưu vào luận điểm đầu tư" dưới câu trả lời AI mà mày thấy hợp lý.</p>';
}
const _initProfile = initProfile;
initProfile = function() {
  _initProfile();
  renderInsights();
};
const _ctx2 = buildPortfolioContextSummary;
buildPortfolioContextSummary = function() {
  const arr = (appData.profile && appData.profile.insights || []).slice(-15);
  const t = arr.map((x) => `- [${x.date}]${x.q ? " (Khi khách hỏi: " + x.q + ")" : ""} ${x.text.slice(0, 700)}`).join("\n");
  return (t ? "LUẬN ĐIỂM ĐẦU TƯ KHÁCH ĐÃ CHỐT TỪ CÁC LẦN TƯ VẤN TRƯỚC (giữ nhất quán; nếu số liệu mới mâu thuẫn thì nói rõ cần điều chỉnh):\n" + t + "\n\n" : "") + _ctx2();
};
function parseVNDate(s) {
  const m = /(\d+)\/(\d+)\/(\d+)/.exec(s || "");
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
}
function renderDivKpis() {
  const D = appData.dividends || [], now = /* @__PURE__ */ new Date(), from = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  const cash = D.reduce((s, d) => s + (d.netCash || 0), 0), bonus = D.reduce((s, d) => s + (d.stockReceived || 0), 0);
  const ds = D.map((d) => parseVNDate(d.date)).filter(Boolean).sort((a, b) => a - b);
  const l12 = D.filter((d) => {
    const t = parseVNDate(d.date);
    return t && t >= from && t <= now;
  });
  const l12cash = l12.reduce((s, d) => s + (d.netCash || 0), 0);
  const fmt = (d) => String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  const hasCash = new Set(D.filter((d) => d.netCash > 0).map((d) => d.monthNum));
  const gaps = [...Array(12).keys()].map((i) => i + 1).filter((m) => !hasCash.has(m));
  const set = (id, t) => {
    const e = $(id);
    if (e) e.textContent = t;
  };
  const range = ds.length ? `${ds[0].getFullYear()}–${ds[ds.length - 1].getFullYear()}` : "";
  set("kpi-total-dividends", formatVND(cash));
  set("kpi-div-sub", ds.length ? `Sau thuế 5% TNCN • ${D.length} đợt • ${fmt(ds[0])} → ${fmt(ds[ds.length - 1])}` : "Chưa có đợt cổ tức nào — nhập ở form bên dưới");
  set("kpi-div-12m", formatVND(l12cash));
  set("kpi-div-12m-sub", `${l12.length} đợt trong 12 tháng gần nhất (≈ ${formatShortVND(l12cash / 12)}/tháng)`);
  set("kpi-div-bonus", bonus.toLocaleString("vi-VN") + " cp");
  set("kpi-div-bonus-sub", "Cổ phiếu thưởng nhận thêm — hạ giá vốn tự nhiên");
  set("kpi-div-gaps", gaps.length ? gaps.map((m) => "T" + m).join(", ") : "Đã phủ đủ 12 tháng");
  set("kpi-div-gaps-sub", gaps.length ? "Tháng chưa từng có cổ tức tiền mặt — mục tiêu lấp dòng tiền" : "Mọi tháng đều có cổ tức tiền mặt");
  document.querySelectorAll(".div-count-text").forEach((e) => {
    e.textContent = `${D.length} đợt cổ tức thực nhận${range ? " (" + range + ")" : ""}`;
  });
  document.querySelectorAll(".div-count-n").forEach((e) => {
    e.textContent = D.length;
  });
}
const _renderDiv = renderDividendsSection;
renderDividendsSection = function() {
  _renderDiv();
  renderDivKpis();
};
window.renderDividendsSection = renderDividendsSection;
let advGenerating = false, advFailedHash = null;
function advisorHash() {
  const d = appData.dividends || [], p = appData.profile || {};
  const str = JSON.stringify({ m: appData.monthlyAssets, p: appData.openPositions.map((x) => [x.ticker, x.qty, x.divQty || 0, x.avgCost]), d: [d.length, d.reduce((s, x) => s + (x.netCash || 0) + (x.stockReceived || 0), 0)], r: appData.realizedStats, g: [p.goals, p.risk, p.notes, (p.insights || []).length] });
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (h << 5) + h + str.charCodeAt(i) | 0;
  return String(h);
}
function localReport() {
  const ms = appData.monthlyAssets, s = ms[ms.length - 1], pv = ms[ms.length - 2];
  const m = calculatePyramidMetrics(s), pm = pv && calculatePyramidMetrics(pv), d = pm ? m.total - pm.total : null;
  let score = 88;
  if (m.pct1 < 15) score -= 6;
  if (m.pct4 > 10) score -= 8;
  if (m.pct3 >= 25 && m.pct3 <= 50) score += 4;
  score = Math.min(98, Math.max(60, score));
  const strengths = [], warnings = [];
  if (d != null && d > 0) strengths.push(`**Tài sản ròng tăng:** +${formatShortVND(d)} so với kỳ trước.`);
  if (m.pct3 >= 25 && m.pct3 <= 50) strengths.push(`**Tầng 3 tăng trưởng cân đối:** ${m.pct3.toFixed(1)}% tổng tài sản.`);
  if (m.pct1 >= 15) strengths.push(`**Tầng 1 phòng thủ đủ dày:** ${m.pct1.toFixed(1)}%.`);
  if (d != null && d < 0) warnings.push(`**Tài sản ròng giảm:** -${formatShortVND(-d)} so với kỳ trước.`);
  if (m.pct1 < 15) warnings.push(`**Tầng 1 phòng thủ mỏng:** chỉ ${m.pct1.toFixed(1)}% (dưới 15%).`);
  if (m.pct4 > 10) warnings.push(`**Crypto vượt trần 10%:** đang ${m.pct4.toFixed(1)}%.`);
  return {
    score,
    label: score >= 85 ? "Rất Vững Vàng" : score >= 75 ? "Cân Đối Tốt" : "Cần Tái Cơ Cấu",
    summary: `Tại kỳ ${s.label.replace(" (Hiện tại)", "")}, tổng tài sản ròng đạt ${formatVND(m.total)}${d == null ? "" : ` (${d >= 0 ? "tăng" : "giảm"} ${formatShortVND(Math.abs(d))} so với kỳ trước)`}. Cơ cấu: Tầng 1 ${m.pct1.toFixed(1)}%, Tầng 2 ${(m.pct2 || 0).toFixed(1)}%, Tầng 3 ${m.pct3.toFixed(1)}%, Crypto ${m.pct4.toFixed(1)}%.`,
    strengths: strengths.length ? strengths : ["Chưa đủ dữ liệu để rút ra điểm mạnh nổi bật."],
    warnings: warnings.length ? warnings : ["Chưa phát hiện cảnh báo theo các ngưỡng cơ bản."],
    actions: ['Bấm "Cập nhật báo cáo bằng AI" (cần ít nhất 1 API key) để AI lập khuyến nghị chi tiết theo dữ liệu mới nhất.']
  };
}
function advBar() {
  let b = $("advisor-report-bar");
  if (!b) {
    b = document.createElement("div");
    b.id = "advisor-report-bar";
    b.className = "mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400";
    $("advisor-summary-text").insertAdjacentElement("afterend", b);
  }
  return b;
}
function setAdvBar(txt, btn = true) {
  advBar().innerHTML = `<span>${escHtml(txt)}</span>` + (btn ? '<button type="button" onclick="renderAdvisorReport(true)" class="px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/60 transition">↻ Cập nhật báo cáo bằng AI</button>' : "");
}
function paintReport(r, note) {
  const li = (c, t) => `<li class="flex items-start gap-2"><span class="${c} font-bold">•</span><span>${formatChatMarkdown(t)}</span></li>`;
  $("advisor-health-score").innerHTML = `${r.score}<span class="text-lg text-slate-300">/100</span>`;
  $("advisor-health-label").textContent = r.label || (r.score >= 85 ? "Rất Vững Vàng" : r.score >= 75 ? "Cân Đối Tốt" : "Cần Tái Cơ Cấu");
  $("advisor-summary-text").textContent = r.summary;
  $("advisor-strengths-list").innerHTML = r.strengths.map((t) => li("text-emerald-500", t)).join("");
  $("advisor-warnings-list").innerHTML = r.warnings.map((t) => li("text-amber-500", t)).join("");
  $("advisor-actions-list").innerHTML = r.actions.map((t, i) => `<li class="flex items-start gap-2"><span class="text-blue-500 font-bold">${i + 1}.</span><span>${formatChatMarkdown(t)}</span></li>`).join("");
  setAdvBar(note || `Báo cáo do AI (${r.via}) lập lúc ${new Date(r.at).toLocaleString("vi-VN")} — dữ liệu chưa đổi nên giữ nguyên.`);
}
function parseReportJson(t) {
  const m = (t || "").match(/\{[\s\S]*\}/);
  if (!m) throw new Error("AI không trả về JSON");
  const j = JSON.parse(m[0]), arr = (a) => Array.isArray(a) ? a.map(String).filter(Boolean).slice(0, 6) : [];
  if (!j.summary || !arr(j.strengths).length && !arr(j.warnings).length) throw new Error("JSON thiếu nội dung");
  return { score: Math.min(100, Math.max(0, Math.round(+j.score) || 75)), label: String(j.label || ""), summary: String(j.summary), strengths: arr(j.strengths), warnings: arr(j.warnings), actions: arr(j.actions) };
}
async function generateAdvisorReport(isManual = false) {
  if (advGenerating) return;
  advGenerating = true;
  const hash = advisorHash(), fails = [];
  setAdvBar("⏳ AI đang phân tích dữ liệu mới nhất...", false);
  try {
    const chain = aiChain();
    if (!chain.length) throw new Error("chưa có API key AI nào");
    const keep = appData.selectedMonthId;
    appData.selectedMonthId = appData.monthlyAssets[appData.monthlyAssets.length - 1].id;
    let ctx;
    try {
      ctx = buildPortfolioContextSummary();
    } finally {
      appData.selectedMonthId = keep;
    }
    const system = `Bạn là Cố Vấn Tài Chính DEVIC Wealth tại Việt Nam, lập báo cáo chẩn đoán danh mục. Hôm nay: ${(/* @__PURE__ */ new Date()).toLocaleDateString("vi-VN")}.

${ctx}

Chỉ trả về DUY NHẤT một JSON hợp lệ (không markdown, không giải thích) dạng {"score":số nguyên 40-98,"label":"nhãn ngắn","summary":"2-3 câu tóm tắt kỳ gần nhất, nêu thay đổi so với kỳ trước","strengths":["3-4 điểm mạnh"],"warnings":["2-4 cảnh báo"],"actions":["3-4 khuyến nghị hành động cụ thể, có số tiền/mã/tỷ trọng"]}. Mỗi mục tối đa 220 ký tự, bắt đầu bằng cụm tiêu đề in đậm dạng **Tiêu đề:**. Chỉ dựa trên dữ liệu ở trên, không bịa số liệu; bám hồ sơ, mục tiêu và luận điểm đã chốt của khách nếu có.`;
    for (const id of chain) {
      try {
        const meta = AI_OTHERS.find((x) => x.id === id);
        const model = id === "gemini" ? appData.ai.model || "gemini-3-flash-preview" : aiCfg(id).model || meta && meta.model;
        const r = await callProvider(id, system, [{ role: "user", text: "Lập báo cáo chẩn đoán theo dữ liệu mới nhất, chỉ trả JSON." }], 0, model);
        appData.advisorReport = { ...parseReportJson(r.text), hash, at: Date.now(), via: r.name };
        advFailedHash = null;
        saveData();
        paintReport(appData.advisorReport);
        if (isManual) showToast("Đã cập nhật báo cáo bằng " + r.name + "!");
        return;
      } catch (e) {
        fails.push(((AI_OTHERS.find((x) => x.id === id) || {}).name || "Gemini") + ": " + String(e.message).slice(0, 60));
      }
    }
    throw new Error(fails.join(" | "));
  } catch (e) {
    advFailedHash = hash;
    const old = appData.advisorReport, why = String(e.message).slice(0, 160);
    old ? paintReport(old, `⚠ Chưa cập nhật được báo cáo AI mới (${why}) — đang hiện báo cáo gần nhất, có thể đã cũ.`) : paintReport(localReport(), `⚠ Chưa gọi được AI (${why}) — đang hiện báo cáo tự tính từ số liệu.`);
    if (isManual) showToast("Chưa cập nhật được báo cáo AI: " + why, "error");
  } finally {
    advGenerating = false;
  }
}
function renderAdvisorReport(force) {
  const hash = advisorHash(), r = appData.advisorReport, vis = !$("tab-advisor").classList.contains("hidden");
  if (!force && r && r.hash === hash) return paintReport(r);
  if (!force && (!vis || advGenerating || advFailedHash === hash)) {
    return r ? paintReport(r, "Dữ liệu đã thay đổi — báo cáo sẽ được AI cập nhật khi mở tab này (hoặc bấm nút bên cạnh).") : paintReport(localReport(), "Báo cáo tự tính từ số liệu — mở tab này để AI lập báo cáo chi tiết.");
  }
  generateAdvisorReport(!!force);
}
window.renderAdvisorReport = renderAdvisorReport;
updateAdvisorHealthScore = function() {
  renderAdvisorReport(false);
};
const _switchTab = window.switchTab;
window.switchTab = function(id) {
  _switchTab(id);
  if (id === "advisor") renderAdvisorReport(false);
};
function isSeedTrade(t) {
  return DEFAULT_DATA.tradeLog.some((x) => x.date === t.date && x.ticker === t.ticker && x.qty === t.qty && x.buyPrice === t.buyPrice && x.sellPrice === t.sellPrice);
}
function tradeInTotals(t) {
  return isSeedTrade(t) || t.inTotals;
}
function addRealized(pnl, inTotals, sign) {
  const r = appData.realizedStats;
  r.netProfit += sign * pnl;
  if (inTotals) {
    if (pnl > 0) r.totalWins += sign * pnl;
    else r.totalLosses += sign * pnl;
  }
}
function reverseTradeEffect(t) {
  const ex = appData.openPositions.find((p) => p.ticker === t.ticker);
  if (t.status === "OPEN") {
    if (!ex) return;
    const nq = ex.qty - t.qty;
    if (nq <= 0) {
      ex.qty = 0;
      if (!(ex.divQty > 0)) appData.openPositions = appData.openPositions.filter((p) => p !== ex);
    } else {
      const c = Math.round((ex.qty * ex.avgCost - t.qty * t.buyPrice) / nq);
      if (c > 0) ex.avgCost = c;
      ex.qty = nq;
    }
  } else if (ex) ex.qty += t.qty;
  else appData.openPositions.unshift({ ticker: t.ticker, broker: t.broker, sector: "Khác / Mới", qty: t.qty, divQty: 0, avgCost: t.buyPrice, marketPrice: t.sellPrice, refPrice: t.sellPrice, priceSource: "Hoàn tác lệnh bán", reason: "Khôi phục sau khi sửa/xóa lệnh bán" });
}
function applyTradeEffect(e, affect) {
  const fr = e.broker === "VPS" ? 2e-3 : 3e-4, ex = appData.openPositions.find((p) => p.ticker === e.ticker);
  if (e.type === "BUY") {
    const eff = Math.round(e.price * (1 + fr));
    if (affect) {
      if (ex) {
        const nq = ex.qty + e.qty;
        ex.avgCost = Math.round((ex.qty * ex.avgCost + e.qty * eff) / nq);
        ex.qty = nq;
        ex.marketPrice = e.price;
      } else appData.openPositions.unshift({ ticker: e.ticker, broker: e.broker, sector: "Khác / Mới", qty: e.qty, divQty: 0, avgCost: eff, marketPrice: e.price, refPrice: e.price, priceSource: "Mới mua", reason: e.note });
    }
    return { date: e.date, broker: e.broker, ticker: e.ticker, qty: e.qty, buyPrice: eff, sellPrice: 0, netPnl: 0, status: "OPEN", note: e.note };
  }
  const buyPrice = affect && ex ? ex.avgCost : e.buy || e.price;
  const pnl = Math.round((e.price - buyPrice) * e.qty - e.price * e.qty * (fr + 1e-3));
  if (affect && ex) {
    ex.qty = Math.max(0, ex.qty - e.qty);
    if (ex.qty === 0 && !(ex.divQty > 0)) appData.openPositions = appData.openPositions.filter((p) => p !== ex);
  }
  addRealized(pnl, e.inTotals, 1);
  return { date: e.date, broker: e.broker, ticker: e.ticker, qty: e.qty, buyPrice, sellPrice: e.price, netPnl: pnl, status: pnl >= 0 ? "WIN" : "LOSS", note: e.note };
}
function tradeLabel(t) {
  return (t.status === "OPEN" ? "MUA " : t.netPnl < 0 ? "BÁN (cắt lỗ) " : "BÁN ") + t.qty + " " + t.ticker + " ngày " + t.date;
}
window.deleteTrade = async function(idx) {
  const t = appData.tradeLog[idx];
  if (!t) return;
  const seed = isSeedTrade(t);
  const ok = await showPwaConfirmModal({
    title: "Xóa lệnh giao dịch",
    message: `Xóa lệnh ${tradeLabel(t)}?

` + (seed ? "Đây là lệnh lịch sử: chỉ xóa dòng nhật ký và trừ khỏi thống kê lãi/lỗ, KHÔNG đổi danh mục đang giữ." : "Lệnh này do bạn nhập trong app: sẽ HOÀN TÁC cả khối lượng và giá vốn trong danh mục đang giữ."),
    danger: true,
    confirmText: "Xóa lệnh"
  });
  if (!ok) return;
  if (!seed) reverseTradeEffect(t);
  if (t.status !== "OPEN") addRealized(t.netPnl, tradeInTotals(t), -1);
  appData.tradeLog.splice(idx, 1);
  saveData();
  renderStocksSection();
  showToast("Đã xóa lệnh " + t.ticker);
};
window.closeTradeEdit = function() {
  const o = $("trade-edit-overlay");
  if (o) o.remove();
};
window.openTradeEdit = function(idx) {
  const t = appData.tradeLog[idx];
  if (!t) return;
  const isBuy = t.status === "OPEN", fr = t.broker === "VPS" ? 2e-3 : 3e-4, seed = isSeedTrade(t);
  const [d, m, y] = (t.date || "").split("/"), iso = y ? `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}` : "";
  const price = isBuy ? Math.round(t.buyPrice / (1 + fr)) : t.sellPrice;
  const inp = "w-full px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700";
  const o = document.createElement("div");
  o.id = "trade-edit-overlay";
  o.className = "fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50";
  o.innerHTML = `<div class="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-3 text-xs max-h-[90vh] overflow-y-auto">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">Sửa lệnh giao dịch</h3>
        <div class="grid grid-cols-2 gap-3">
          <label class="font-semibold">Loại lệnh<select id="te-type" onchange="document.getElementById('te-buy-wrap').style.display=this.value==='SELL'?'':'none'" class="${inp}"><option value="BUY" ${isBuy ? "selected" : ""}>MUA</option><option value="SELL" ${isBuy ? "" : "selected"}>BÁN / CẮT LỖ</option></select></label>
          <label class="font-semibold">Sàn<select id="te-broker" class="${inp}"><option ${t.broker === "VPS" ? "selected" : ""}>VPS</option><option ${t.broker === "TCBS" ? "selected" : ""}>TCBS</option>${["VPS", "TCBS"].includes(t.broker) ? "" : `<option selected>${escHtml(t.broker)}</option>`}</select></label>
          <label class="font-semibold">Mã CP<input id="te-ticker" value="${escHtml(t.ticker)}" class="${inp} uppercase font-bold" /></label>
          <label class="font-semibold">Ngày<input id="te-date" type="date" value="${iso}" class="${inp}" /></label>
          <label class="font-semibold">Giá khớp (đ)<input id="te-price" type="number" min="1" value="${price}" class="${inp} num" /></label>
          <label class="font-semibold">Khối lượng<input id="te-qty" type="number" min="1" value="${t.qty}" class="${inp} num" /></label>
          <label id="te-buy-wrap" class="font-semibold col-span-2" style="display:${isBuy ? "none" : ""}">Giá vốn của lệnh bán (đ)<input id="te-buy" type="number" min="0" value="${isBuy ? "" : t.buyPrice}" class="${inp} num" /></label>
          <label class="font-semibold col-span-2">Ghi chú & bài học<input id="te-note" value="${escHtml(t.note)}" class="${inp}" /></label>
        </div>
        <label class="flex items-start gap-2 font-semibold"><input id="te-affect" type="checkbox" ${seed ? "" : "checked"} class="mt-0.5 accent-emerald-600" /><span>Cập nhật cả danh mục đang giữ (khối lượng, giá vốn) theo lệnh đã sửa<br><span class="font-normal text-slate-400">${seed ? "Đây là lệnh lịch sử nên mặc định chỉ sửa nhật ký." : "Lệnh do mày nhập trong app nên mặc định hoàn tác rồi áp dụng lại lên danh mục."}</span></span></label>
        <div class="flex justify-end gap-2 pt-1"><button type="button" onclick="closeTradeEdit()" class="px-4 py-2 rounded-xl font-semibold border border-slate-200 dark:border-slate-700">Hủy</button><button type="button" onclick="saveTradeEdit(${idx})" class="px-4 py-2 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Lưu thay đổi</button></div></div>`;
  document.body.appendChild(o);
};
window.saveTradeEdit = function(idx) {
  const old = appData.tradeLog[idx];
  if (!old) return;
  const raw = $("te-date").value, e = {
    type: $("te-type").value,
    broker: $("te-broker").value,
    ticker: $("te-ticker").value.trim().toUpperCase(),
    date: raw ? raw.split("-").reverse().join("/") : old.date,
    price: Number($("te-price").value),
    qty: Number($("te-qty").value),
    buy: Number($("te-buy").value) || 0,
    note: $("te-note").value.trim() || "Giao dịch",
    inTotals: tradeInTotals(old)
  };
  if (!e.ticker || !(e.price > 0) || !(e.qty > 0)) return showToast("Nhập đủ mã, giá và khối lượng hợp lệ", "error");
  const affect = $("te-affect").checked;
  if (affect) reverseTradeEffect(old);
  if (old.status !== "OPEN") addRealized(old.netPnl, tradeInTotals(old), -1);
  const entry = applyTradeEffect(e, affect);
  if (e.inTotals) entry.inTotals = true;
  appData.tradeLog.splice(idx, 1, entry);
  closeTradeEdit();
  saveData();
  renderStocksSection();
  showToast("Đã cập nhật lệnh " + entry.ticker);
};
function renderTradeLog() {
  const filter = ($("trade-filter-select") || {}).value || "ALL", tbody = $("trade-log-tbody");
  if (!tbody) return;
  tbody.innerHTML = appData.tradeLog.map((t, i) => ({ t, i })).filter((x) => filter === "ALL" || x.t.status === filter).map(({ t, i }) => {
    const pc = t.netPnl > 0 ? "text-emerald-600 dark:text-emerald-400" : t.netPnl < 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400";
    return `<tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"><td class="num py-2.5 px-2.5 text-slate-500">${t.date}</td><td class="py-2.5 px-2.5 font-semibold">${t.broker}</td><td class="py-2.5 px-2.5 font-extrabold">${t.ticker}</td><td class="num py-2.5 px-2.5 text-right">${t.qty.toLocaleString("vi-VN")}</td><td class="num py-2.5 px-2.5 text-right">${t.buyPrice.toLocaleString("vi-VN")}</td><td class="num py-2.5 px-2.5 text-right">${t.sellPrice > 0 ? t.sellPrice.toLocaleString("vi-VN") : "—"}</td><td class="num py-2.5 px-2.5 text-right font-bold ${pc}">${t.netPnl !== 0 ? (t.netPnl > 0 ? "+" : "") + formatVND(t.netPnl) : "Đang giữ"}</td><td class="py-2.5 px-2.5 text-xs text-slate-500 dark:text-slate-400">${escHtml(t.note)}</td><td class="py-2.5 px-2.5 whitespace-nowrap text-right"><button type="button" onclick="openTradeEdit(${i})" title="Sửa lệnh" class="px-1.5 text-slate-400 hover:text-emerald-600">✎</button><button type="button" onclick="deleteTrade(${i})" title="Xóa lệnh" class="px-1.5 text-slate-400 hover:text-rose-600">🗑</button></td></tr>`;
  }).join("");
}
window.renderTradeLog = renderTradeLog;
function initApp() {
  const _coreUrl = document.getElementById("core-sheet-url");
  if (_coreUrl && appData.coreSheetUrl) _coreUrl.value = appData.coreSheetUrl;
  initMonthSelector();
  syncPriceConfigToUI();
  renderPyramidSection();
  renderNetWorthTrendChart();
  renderStocksSection();
  renderDividendsSection();
  updateAdvisorHealthScore();
  updateRebalanceSimulator();
  renderAiChatMessages();
  if (autoRefreshTimerId) {
    clearInterval(autoRefreshTimerId);
    autoRefreshTimerId = null;
  }
  const intervalMs = parseInt(appData.priceEngine?.refreshIntervalMs || 0, 10) || 0;
  if (intervalMs > 0) {
    autoRefreshTimerId = setInterval(() => window.fetchAutoStockPrices(true), intervalMs);
  }
  safeCreateIcons();
}
window.triggerImportBackupJSON = function triggerImportBackupJSON() {
  const inp = document.getElementById("pwa-import-json-input");
  if (inp) {
    inp.value = "";
    inp.click();
  }
};
window.handleImportBackupFile = async function handleImportBackupFile(inputEl) {
  const file = inputEl && inputEl.files && inputEl.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    const check = validateBackupJsonText(text);
    if (!check.valid || !check.data) {
      showToast(check.error || "File JSON không hợp lệ", "error");
      return;
    }
    const confirmed = await showImportBackupConfirmModal(check);
    if (!confirmed) return;
    const restored = await createPreImportAndRestore(appData, check.data);
    appData = normalizeLoaded(restored);
    saveData();
    initMonthSelector();
    initApp();
    initExtras();
    renderOtherAi();
    await renderBackupSnapshotsList();
    showToast("Đã khôi phục dữ liệu từ file JSON (bản cũ đã được sao lưu dự phòng)!");
  } catch (err) {
    showToast("Không đọc được file JSON: " + (err && err.message ? err.message : String(err)), "error");
  } finally {
    if (inputEl) inputEl.value = "";
  }
};
window.createManualBackupSnapshot = async function createManualBackupSnapshot() {
  await saveBackupSnapshot(appData, "manual", "Sao lưu thủ công bởi người dùng");
  await renderBackupSnapshotsList();
  showToast("Đã chụp bản sao lưu vào IndexedDB trên thiết bị!");
};
window.restoreLocalSnapshot = async function restoreLocalSnapshot(snapshotId) {
  const ok = await showPwaConfirmModal({
    title: "Khôi phục từ bản sao lưu cục bộ",
    message: "Bản dữ liệu hiện tại sẽ được tự động sao lưu trước khi khôi phục về mốc đã chọn. Tiếp tục?",
    confirmText: "Khôi phục ngay"
  });
  if (!ok) return;
  const res = await restoreFromSnapshotId(appData, snapshotId);
  if (!res) {
    showToast("Không tìm thấy bản sao lưu đã chọn", "error");
    return;
  }
  appData = normalizeLoaded(res.restored);
  saveData();
  initMonthSelector();
  initApp();
  initExtras();
  renderOtherAi();
  await renderBackupSnapshotsList();
  showToast("Đã khôi phục dữ liệu từ bản sao lưu: " + res.snapshot.label);
};
window.downloadLocalSnapshot = async function downloadLocalSnapshot(snapshotId) {
  const list = await getBackupList();
  const found = list.find((x) => x.id === snapshotId);
  if (!found) return;
  const blob = new Blob([JSON.stringify(stripSecretsForBackup(found.data), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "DEVIC_Snapshot_" + new Date(found.createdAt).toISOString().slice(0, 10) + ".json";
  a.click();
  URL.revokeObjectURL(url);
  showToast("Đã tải xuống bản sao lưu JSON");
};
async function renderBackupSnapshotsList() {
  const container = document.getElementById("pwa-backup-snapshots-list");
  if (!container) return;
  const list = await getBackupList();
  if (!list.length) {
    container.innerHTML = '<div class="text-slate-400">Chưa có bản sao lưu tự động nào trên thiết bị này.</div>';
    return;
  }
  container.innerHTML = list.slice(0, 8).map((b) => {
    const dt = new Date(b.createdAt).toLocaleString("vi-VN");
    return `
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/70">
            <div>
              <div class="font-bold text-slate-800 dark:text-slate-100">${escHtml(b.label)}</div>
              <div class="text-[11px] text-slate-500 dark:text-slate-400">${dt} • ${b.counts.monthlyAssets} tháng • ${b.counts.openPositions} mã • ${b.counts.tradeLog} lệnh</div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="downloadLocalSnapshot('${b.id}')" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">Tải JSON</button>
              <button type="button" onclick="restoreLocalSnapshot('${b.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold">Khôi phục</button>
            </div>
          </div>
        `;
  }).join("");
}
function showDashboardToast(msg, type = "info") {
  showToast(msg, type);
}
async function bootDashboardApp() {
  const boot = await bootOfflineStorage(JSON.parse(JSON.stringify(DEFAULT_DATA)));
  appData = normalizeLoaded(ensureRecordIds(boot.appData));
  if (Array.isArray(boot.chatHistory) && boot.chatHistory.length) {
    aiChatHistory = boot.chatHistory;
  }
  const backendBadge = document.getElementById("pwa-storage-backend-badge");
  if (backendBadge) {
    backendBadge.textContent = boot.storageBackend === "indexeddb" ? "IndexedDB Offline" : "Lưu cục bộ (" + boot.storageBackend + ")";
  }
  syncEngine = new OfflineSyncEngine({
    getAppData: () => appData,
    applySyncedAppData: async (nextData) => {
      appData = normalizeLoaded(ensureRecordIds(nextData));
      mirrorStateToLocalStorage(appData, aiChatHistory);
      await persistOfflineState(appData, aiChatHistory);
      initMonthSelector();
      initApp();
      initExtras();
      renderOtherAi();
      await renderBackupSnapshotsList();
    },
    onStatusChange: (snapshot) => {
      updateSyncStatusBar(snapshot);
    },
    onConflict: (report) => showConflictResolutionModal(report),
    onToast: (msg, type) => showToast(msg, type)
  });
  initApp();
  initExtras();
  renderOtherAi();
  await syncEngine.init();
  await renderBackupSnapshotsList();
  if (boot.migrated) {
    showToast("Đã chuyển dữ liệu sang IndexedDB để dùng offline an toàn!", "success");
  }
  if (appData.sync && appData.sync.url && navigator.onLine) {
    void syncEngine.processQueue(true).then(() => {
      if (appData.sync && appData.sync.url) {
        return syncEngine.pullNow(false);
      }
    });
  }
  window.addEventListener("pagehide", () => {
    mirrorStateToLocalStorage(appData, aiChatHistory);
  });
}
export {
  bootDashboardApp,
  showDashboardToast
};
