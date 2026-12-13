import { appendChangelog, ensureRecordIds, getBackupSnapshotById, listBackupSnapshots, saveBackupSnapshot } from "./db.js";
function validateBackupJsonText(rawText) {
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { valid: false, error: "File JSON kh\xF4ng h\u1EE3p l\u1EC7 (l\u1ED7i c\xFA ph\xE1p JSON)." };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { valid: false, error: "C\u1EA5u tr\xFAc file kh\xF4ng ph\u1EA3i \u0111\u1ED1i t\u01B0\u1EE3ng d\u1EEF li\u1EC7u DEVIC Wealth." };
  }
  const obj = parsed;
  if (!Array.isArray(obj.monthlyAssets) || obj.monthlyAssets.length === 0) {
    return { valid: false, error: "Thi\u1EBFu d\u1EEF li\u1EC7u t\xE0i s\u1EA3n theo th\xE1ng (monthlyAssets)." };
  }
  if (!Array.isArray(obj.openPositions)) {
    return { valid: false, error: "Thi\u1EBFu danh s\xE1ch c\u1ED5 phi\u1EBFu n\u1EAFm gi\u1EEF (openPositions)." };
  }
  const firstMonth = obj.monthlyAssets[0];
  if (!firstMonth || typeof firstMonth.id !== "string" || typeof firstMonth.cash !== "number") {
    return { valid: false, error: "\u0110\u1ECBnh d\u1EA1ng k\u1EF3 t\xE0i s\u1EA3n trong monthlyAssets kh\xF4ng \u0111\xFAng chu\u1EA9n DEVIC." };
  }
  const normalized = ensureRecordIds(obj);
  const ts = normalized.meta?.updatedAt || 0;
  return {
    valid: true,
    data: normalized,
    summary: {
      months: normalized.monthlyAssets.length,
      positions: normalized.openPositions.length,
      trades: Array.isArray(normalized.tradeLog) ? normalized.tradeLog.length : 0,
      dividends: Array.isArray(normalized.dividends) ? normalized.dividends.length : 0,
      updatedAtLabel: ts ? new Date(ts).toLocaleString("vi-VN") : "Kh\xF4ng r\xF5 th\u1EDDi gian"
    }
  };
}
async function createPreImportAndRestore(currentData, importedData) {
  await saveBackupSnapshot(
    currentData,
    "pre_import",
    "Sao l\u01B0u t\u1EF1 \u0111\u1ED9ng tr\u01B0\u1EDBc khi kh\xF4i ph\u1EE5c t\u1EEB file JSON"
  );
  const keepAi = currentData.ai;
  const keepSync = currentData.sync;
  const restored = ensureRecordIds({
    ...importedData,
    ai: keepAi,
    sync: keepSync,
    meta: {
      ...importedData.meta,
      updatedAt: Date.now(),
      revision: Math.max(currentData.meta?.revision || 1, importedData.meta?.revision || 1) + 1,
      baseRevision: currentData.meta?.baseRevision || 1
    }
  });
  await appendChangelog("import_json_restore", `Restored ${restored.monthlyAssets.length} months, ${restored.tradeLog.length} trades`);
  return restored;
}
async function restoreFromSnapshotId(currentData, snapshotId) {
  const snapshot = await getBackupSnapshotById(snapshotId);
  if (!snapshot) return null;
  await saveBackupSnapshot(
    currentData,
    "pre_import",
    "Sao l\u01B0u tr\u01B0\u1EDBc khi kh\xF4i ph\u1EE5c t\u1EEB b\u1EA3n snapshot c\u1EE5c b\u1ED9"
  );
  const restored = ensureRecordIds({
    ...snapshot.data,
    ai: currentData.ai,
    sync: currentData.sync,
    meta: {
      ...snapshot.data.meta,
      updatedAt: Date.now(),
      revision: (currentData.meta?.revision || 1) + 1,
      baseRevision: currentData.meta?.baseRevision || 1
    }
  });
  await appendChangelog("restore_snapshot", `Restored snapshot ${snapshot.id} (${snapshot.label})`);
  return { snapshot, restored };
}
async function getBackupList() {
  return listBackupSnapshots();
}
export {
  createPreImportAndRestore,
  getBackupList,
  restoreFromSnapshotId,
  validateBackupJsonText
};
