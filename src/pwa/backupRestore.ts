import {appendChangelog, ensureRecordIds, getBackupSnapshotById, listBackupSnapshots, saveBackupSnapshot} from './db';
import type {BackupSnapshot, DevicAppData} from './types';

export interface ImportValidationResult {
  valid: boolean;
  error?: string;
  data?: DevicAppData;
  summary?: {
    months: number;
    positions: number;
    trades: number;
    dividends: number;
    updatedAtLabel: string;
  };
}

export function validateBackupJsonText(rawText: string): ImportValidationResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {valid: false, error: 'File JSON không hợp lệ (lỗi cú pháp JSON).'};
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {valid: false, error: 'Cấu trúc file không phải đối tượng dữ liệu DEVIC Wealth.'};
  }

  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.monthlyAssets) || obj.monthlyAssets.length === 0) {
    return {valid: false, error: 'Thiếu dữ liệu tài sản theo tháng (monthlyAssets).'};
  }
  if (!Array.isArray(obj.openPositions)) {
    return {valid: false, error: 'Thiếu danh sách cổ phiếu nắm giữ (openPositions).'};
  }

  const firstMonth = obj.monthlyAssets[0] as Record<string, unknown>;
  if (!firstMonth || typeof firstMonth.id !== 'string' || typeof firstMonth.cash !== 'number') {
    return {valid: false, error: 'Định dạng kỳ tài sản trong monthlyAssets không đúng chuẩn DEVIC.'};
  }

  const normalized = ensureRecordIds(obj as unknown as DevicAppData);
  const ts = normalized.meta?.updatedAt || 0;
  return {
    valid: true,
    data: normalized,
    summary: {
      months: normalized.monthlyAssets.length,
      positions: normalized.openPositions.length,
      trades: Array.isArray(normalized.tradeLog) ? normalized.tradeLog.length : 0,
      dividends: Array.isArray(normalized.dividends) ? normalized.dividends.length : 0,
      updatedAtLabel: ts ? new Date(ts).toLocaleString('vi-VN') : 'Không rõ thời gian',
    },
  };
}

export async function createPreImportAndRestore(
  currentData: DevicAppData,
  importedData: DevicAppData
): Promise<DevicAppData> {
  await saveBackupSnapshot(
    currentData,
    'pre_import',
    'Sao lưu tự động trước khi khôi phục từ file JSON'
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
      revision: Math.max((currentData.meta?.revision || 1), (importedData.meta?.revision || 1)) + 1,
      baseRevision: currentData.meta?.baseRevision || 1,
    },
  });
  await appendChangelog('import_json_restore', `Restored ${restored.monthlyAssets.length} months, ${restored.tradeLog.length} trades`);
  return restored;
}

export async function restoreFromSnapshotId(
  currentData: DevicAppData,
  snapshotId: string
): Promise<{snapshot: BackupSnapshot; restored: DevicAppData} | null> {
  const snapshot = await getBackupSnapshotById(snapshotId);
  if (!snapshot) return null;
  await saveBackupSnapshot(
    currentData,
    'pre_import',
    'Sao lưu trước khi khôi phục từ bản snapshot cục bộ'
  );
  const restored = ensureRecordIds({
    ...snapshot.data,
    ai: currentData.ai,
    sync: currentData.sync,
    meta: {
      ...snapshot.data.meta,
      updatedAt: Date.now(),
      revision: (currentData.meta?.revision || 1) + 1,
      baseRevision: currentData.meta?.baseRevision || 1,
    },
  });
  await appendChangelog('restore_snapshot', `Restored snapshot ${snapshot.id} (${snapshot.label})`);
  return {snapshot, restored};
}

export async function getBackupList(): Promise<BackupSnapshot[]> {
  return listBackupSnapshots();
}
