function escapeHtml(text) {
  return String(text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function showPwaConfirmModal(opts) {
  return new Promise((resolve) => {
    const existing = document.getElementById("pwa-confirm-overlay");
    if (existing) existing.remove();
    const overlay = document.createElement("div");
    overlay.id = "pwa-confirm-overlay";
    overlay.className = "fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm";
    const btnColor = opts.danger ? "bg-rose-600 hover:bg-rose-700 text-white" : "bg-emerald-600 hover:bg-emerald-700 text-white";
    overlay.innerHTML = `
      <div class="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">${escapeHtml(opts.title)}</h3>
        <p class="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">${escapeHtml(opts.message)}</p>
        <div class="flex justify-end gap-2 pt-1">
          <button type="button" data-action="cancel" class="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800">${escapeHtml(opts.cancelText || "H\u1EE7y")}</button>
          <button type="button" data-action="confirm" class="px-4 py-2 rounded-xl text-xs font-semibold ${btnColor}">${escapeHtml(opts.confirmText || "X\xE1c nh\u1EADn")}</button>
        </div>
      </div>
    `;
    const finish = (val) => {
      overlay.remove();
      resolve(val);
    };
    overlay.querySelector('[data-action="cancel"]')?.addEventListener("click", () => finish(false));
    overlay.querySelector('[data-action="confirm"]')?.addEventListener("click", () => finish(true));
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) finish(false);
    });
    document.body.appendChild(overlay);
  });
}
function showPwaPromptModal(opts) {
  return new Promise((resolve) => {
    const existing = document.getElementById("pwa-prompt-overlay");
    if (existing) existing.remove();
    const overlay = document.createElement("div");
    overlay.id = "pwa-prompt-overlay";
    overlay.className = "fixed inset-0 z-[120] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm";
    overlay.innerHTML = `
      <form class="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">${escapeHtml(opts.title)}</h3>
        <label class="block text-xs font-semibold text-slate-600 dark:text-slate-300">
          ${escapeHtml(opts.label)}
          <input id="pwa-prompt-input" type="text" value="${escapeHtml(opts.defaultValue || "")}" placeholder="${escapeHtml(opts.placeholder || "")}" class="mt-1.5 w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </label>
        <div class="flex justify-end gap-2">
          <button type="button" data-action="cancel" class="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">H\u1EE7y</button>
          <button type="submit" class="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Ti\u1EBFp t\u1EE5c</button>
        </div>
      </form>
    `;
    const input = overlay.querySelector("#pwa-prompt-input");
    const finish = (val) => {
      overlay.remove();
      resolve(val);
    };
    overlay.querySelector('[data-action="cancel"]')?.addEventListener("click", () => finish(null));
    overlay.querySelector("form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      finish(input ? input.value : "");
    });
    document.body.appendChild(overlay);
    input?.focus();
    input?.select();
  });
}
function showConflictResolutionModal(report) {
  return new Promise((resolve) => {
    const existing = document.getElementById("pwa-conflict-overlay");
    if (existing) existing.remove();
    const overlay = document.createElement("div");
    overlay.id = "pwa-conflict-overlay";
    overlay.className = "fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm";
    const locDate = report.summary.localUpdatedAt ? new Date(report.summary.localUpdatedAt).toLocaleString("vi-VN") : "Ch\u01B0a ghi";
    const remDate = report.summary.remoteUpdatedAt ? new Date(report.summary.remoteUpdatedAt).toLocaleString("vi-VN") : "Ch\u01B0a ghi";
    overlay.innerHTML = `
      <div class="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-800 shadow-2xl p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto">
        <div class="flex items-start gap-3">
          <div class="p-2.5 rounded-xl bg-amber-100 dark:bg-amber-950/70 text-amber-600 dark:text-amber-400 shrink-0">
            <span class="font-extrabold text-sm">!</span>
          </div>
          <div>
            <h3 class="font-bold text-base text-slate-900 dark:text-white">Ph\xE1t hi\u1EC7n d\u1EEF li\u1EC7u thay \u0111\u1ED5i \u1EDF c\u1EA3 thi\u1EBFt b\u1ECB n\xE0y v\xE0 Google Sheet</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">
              H\u1EC7 th\u1ED1ng \u0111\xE3 t\u1EF1 \u0111\u1ED9ng sao l\u01B0u an to\xE0n c\u1EA3 2 b\u1EA3n tr\u01B0\u1EDBc khi x\u1EED l\xFD \u0111\u1EC3 b\u1EA1n kh\xF4ng bao gi\u1EDD m\u1EA5t l\u1ECBch s\u1EED \u0111\u1EA7u t\u01B0.
            </p>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div class="font-bold text-emerald-600 dark:text-emerald-400">B\u1EA3n tr\xEAn thi\u1EBFt b\u1ECB n\xE0y</div>
            <div class="mt-1 text-slate-500">C\u1EADp nh\u1EADt: ${escapeHtml(locDate)}</div>
            <div class="mt-0.5 font-semibold">${report.localData.monthlyAssets.length} th\xE1ng \u2022 ${report.localData.openPositions.length} m\xE3 \u2022 ${report.localData.tradeLog.length} l\u1EC7nh</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div class="font-bold text-blue-600 dark:text-blue-400">B\u1EA3n tr\xEAn Google Sheet</div>
            <div class="mt-1 text-slate-500">C\u1EADp nh\u1EADt: ${escapeHtml(remDate)}</div>
            <div class="mt-0.5 font-semibold">${report.remoteData.monthlyAssets.length} th\xE1ng \u2022 ${report.remoteData.openPositions.length} m\xE3 \u2022 ${report.remoteData.tradeLog.length} l\u1EC7nh</div>
          </div>
        </div>

        <div class="p-3 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs space-y-1">
          <div class="font-bold text-amber-800 dark:text-amber-300">T\xF3m t\u1EAFt \u0111i\u1EC3m kh\xE1c bi\u1EC7t:</div>
          <ul class="list-disc ml-4 text-slate-600 dark:text-slate-300 space-y-0.5">
            ${report.summary.diffs.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}
          </ul>
        </div>

        <div class="flex flex-col sm:flex-row sm:justify-end gap-2 pt-1 text-xs">
          <button type="button" data-choice="cancel" class="px-3.5 py-2.5 rounded-xl font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">\u0110\u1EC3 sau</button>
          <button type="button" data-choice="use_remote" class="px-3.5 py-2.5 rounded-xl font-semibold bg-blue-600 hover:bg-blue-700 text-white">T\u1EA3i b\u1EA3n Sheet (v\u1EABn gi\u1EEF sao l\u01B0u m\xE1y)</button>
          <button type="button" data-choice="keep_local" class="px-3.5 py-2.5 rounded-xl font-semibold bg-slate-800 hover:bg-slate-700 text-white">Gi\u1EEF b\u1EA3n m\xE1y & \u0110\u1EA9y l\xEAn Sheet</button>
          <button type="button" data-choice="merge" class="px-3.5 py-2.5 rounded-xl font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">G\u1ED9p th\xF4ng minh 2 b\u1EA3n (Khuy\xEAn d\xF9ng)</button>
        </div>
      </div>
    `;
    const finish = (choice) => {
      overlay.remove();
      resolve(choice);
    };
    overlay.querySelectorAll("[data-choice]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const choice = btn.dataset.choice;
        finish(choice || "cancel");
      });
    });
    document.body.appendChild(overlay);
  });
}
function showImportBackupConfirmModal(validation) {
  return new Promise((resolve) => {
    const existing = document.getElementById("pwa-import-overlay");
    if (existing) existing.remove();
    const s = validation.summary;
    const overlay = document.createElement("div");
    overlay.id = "pwa-import-overlay";
    overlay.className = "fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm";
    overlay.innerHTML = `
      <div class="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">X\xE1c nh\u1EADn kh\xF4i ph\u1EE5c d\u1EEF li\u1EC7u t\u1EEB file JSON</h3>
        <div class="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs space-y-1">
          <div class="font-bold text-emerald-700 dark:text-emerald-300">File h\u1EE3p l\u1EC7 \u2014 S\u1EB5n s\xE0ng nh\u1EADp:</div>
          <div>\u2022 <strong>${s.months}</strong> k\u1EF3 t\xE0i s\u1EA3n th\xE1ng</div>
          <div>\u2022 <strong>${s.positions}</strong> m\xE3 c\u1ED5 phi\u1EBFu n\u1EAFm gi\u1EEF</div>
          <div>\u2022 <strong>${s.trades}</strong> l\u1EC7nh trong nh\u1EADt k\xFD giao d\u1ECBch</div>
          <div>\u2022 <strong>${s.dividends}</strong> \u0111\u1EE3t c\u1ED5 t\u1EE9c</div>
          <div class="text-slate-500">Th\u1EDDi gian file: ${escapeHtml(s.updatedAtLabel)}</div>
        </div>
        <p class="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200 dark:border-amber-900">
          D\u1EEF li\u1EC7u hi\u1EC7n t\u1EA1i tr\xEAn m\xE1y s\u1EBD \u0111\u01B0\u1EE3c <strong>t\u1EF1 \u0111\u1ED9ng sao l\u01B0u m\u1ED9t b\u1EA3n d\u1EF1 ph\xF2ng</strong> tr\u01B0\u1EDBc khi thay th\u1EBF b\u1EB1ng file n\xE0y. C\u1EA5u h\xECnh API key & URL Google Sheet \u0111\u01B0\u1EE3c gi\u1EEF nguy\xEAn.
        </p>
        <div class="flex justify-end gap-2">
          <button type="button" data-action="cancel" class="px-4 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">H\u1EE7y</button>
          <button type="button" data-action="confirm" class="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">Sao l\u01B0u b\u1EA3n c\u0169 & Kh\xF4i ph\u1EE5c ngay</button>
        </div>
      </div>
    `;
    const finish = (ok) => {
      overlay.remove();
      resolve(ok);
    };
    overlay.querySelector('[data-action="cancel"]')?.addEventListener("click", () => finish(false));
    overlay.querySelector('[data-action="confirm"]')?.addEventListener("click", () => finish(true));
    document.body.appendChild(overlay);
  });
}
function showIosInstallGuideModal() {
  const existing = document.getElementById("pwa-ios-install-overlay");
  if (existing) existing.remove();
  const overlay = document.createElement("div");
  overlay.id = "pwa-ios-install-overlay";
  overlay.className = "fixed inset-0 z-[130] flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm";
  overlay.innerHTML = `
    <div class="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl p-5 space-y-4">
      <div class="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
        <h3 class="font-bold text-base text-slate-900 dark:text-white">C\xE0i DEVIC Wealth l\xEAn iPhone / Mac Safari</h3>
        <button type="button" data-close class="px-2 py-1 rounded-lg text-slate-400 hover:text-slate-600 text-sm font-bold">\u2715</button>
      </div>
      <ol class="list-decimal ml-5 space-y-2.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        <li>M\u1EDF \u0111\xFAng \u0111\u1ECBa ch\u1EC9 app b\u1EB1ng tr\xECnh duy\u1EC7t <strong>Safari</strong> tr\xEAn iPhone (kh\xF4ng d\xF9ng tr\xECnh duy\u1EC7t trong Zalo/Facebook).</li>
        <li>Ch\u1EA1m v\xE0o bi\u1EC3u t\u01B0\u1EE3ng <strong>Chia s\u1EBB (Share)</strong> h\xECnh \xF4 vu\xF4ng c\xF3 m\u0169i t\xEAn h\u01B0\u1EDBng l\xEAn \u1EDF thanh d\u01B0\u1EDBi c\xF9ng Safari.</li>
        <li>Cu\u1ED9n xu\u1ED1ng v\xE0 ch\u1ECDn <strong>Th\xEAm v\xE0o MH ch\xEDnh (Add to Home Screen)</strong>.</li>
        <li>Ch\u1EA1m <strong>Th\xEAm (Add)</strong>. T\u1EEB gi\u1EDD b\u1EA1n m\u1EDF app t\u1EEB m\xE0n h\xECnh ch\xEDnh nh\u01B0 \u1EE9ng d\u1EE5ng \u0111\u1ED9c l\u1EADp v\xE0 d\xF9ng \u0111\u01B0\u1EE3c c\u1EA3 khi m\u1EA5t m\u1EA1ng.</li>
      </ol>
      <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 text-[11px] text-slate-500 dark:text-slate-400">
        Tr\xEAn macOS / Windows d\xF9ng Chrome ho\u1EB7c Edge: b\u1EA5m bi\u1EC3u t\u01B0\u1EE3ng <strong>C\xE0i \u0111\u1EB7t (+)</strong> tr\xEAn thanh \u0111\u1ECBa ch\u1EC9 ho\u1EB7c n\xFAt <strong>C\xE0i App</strong> tr\xEAn thanh ti\xEAu \u0111\u1EC1.
      </div>
      <div class="flex justify-end">
        <button type="button" data-close class="px-4 py-2 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white">\u0110\xE3 hi\u1EC3u</button>
      </div>
    </div>
  `;
  overlay.querySelectorAll("[data-close]").forEach((el) => {
    el.addEventListener("click", () => overlay.remove());
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });
  document.body.appendChild(overlay);
}
export {
  showConflictResolutionModal,
  showImportBackupConfirmModal,
  showIosInstallGuideModal,
  showPwaConfirmModal,
  showPwaPromptModal
};
