import {ensureRecordIds, mergeAiConfig, normalizeAiForComparison, stableHash} from './db';
import type {
  ConflictReport,
  DevicAppData,
  DividendEntry,
  InsightEntry,
  MonthlyAssetSnapshot,
  RecordMetaFields,
  ScreenedCoreStock,
  StockPosition,
  TradeLogEntry,
} from './types';

function recordPayloadHash(rec: RecordMetaFields): string {
  const clone: Record<string, unknown> = {...(rec as Record<string, unknown>)};
  delete clone._updatedAt;
  delete clone._id;
  return stableHash(clone);
}

function mergeArraysById<T extends RecordMetaFields>(
  localArr: T[],
  remoteArr: T[],
  fallbackKeyFn: (item: T) => string,
  sectionLabel: string,
  diffs: string[]
): {merged: T[]; hadHardConflict: boolean} {
  const localMap = new Map<string, T>();
  const remoteMap = new Map<string, T>();

  localArr.forEach((item) => {
    const key = item._id || fallbackKeyFn(item);
    localMap.set(key, {...item, _id: key});
  });

  remoteArr.forEach((item) => {
    const key = item._id || fallbackKeyFn(item);
    remoteMap.set(key, {...item, _id: key});
  });

  const allKeys = new Set<string>([...localMap.keys(), ...remoteMap.keys()]);
  const merged: T[] = [];
  let hadHardConflict = false;
  let addedLocal = 0;
  let addedRemote = 0;
  let updatedCount = 0;

  for (const key of allKeys) {
    const loc = localMap.get(key);
    const rem = remoteMap.get(key);

    if (loc && !rem) {
      merged.push(loc);
      addedLocal++;
      continue;
    }
    if (!loc && rem) {
      merged.push(rem);
      addedRemote++;
      continue;
    }
    if (loc && rem) {
      const hLoc = recordPayloadHash(loc);
      const hRem = recordPayloadHash(rem);
      if (hLoc === hRem) {
        const latestTs = Math.max(loc._updatedAt || 0, rem._updatedAt || 0);
        merged.push({...rem, ...loc, _updatedAt: latestTs});
      } else {
        updatedCount++;
        const tLoc = loc._updatedAt || 0;
        const tRem = rem._updatedAt || 0;
        // If both sides modified the exact same record at close/divergent times, flag manual review option
        if (tLoc > 0 && tRem > 0) {
          hadHardConflict = true;
        }
        merged.push(tLoc >= tRem ? loc : rem);
      }
    }
  }

  if (addedLocal > 0) diffs.push(`${sectionLabel}: +${addedLocal} mục từ máy này`);
  if (addedRemote > 0) diffs.push(`${sectionLabel}: +${addedRemote} mục từ Google Sheet`);
  if (updatedCount > 0) diffs.push(`${sectionLabel}: ${updatedCount} mục thay đổi ở 2 phía`);

  return {merged, hadHardConflict};
}

export function buildConflictReport(rawLocal: DevicAppData, rawRemote: DevicAppData): ConflictReport {
  const localData = ensureRecordIds(rawLocal);
  const remoteData = ensureRecordIds(rawRemote);
  const diffs: string[] = [];

  const monthMerge = mergeArraysById<MonthlyAssetSnapshot>(
    localData.monthlyAssets || [],
    remoteData.monthlyAssets || [],
    (m) => `month:${m.id}`,
    'Tài sản tháng',
    diffs
  );
  monthMerge.merged.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const posMerge = mergeArraysById<StockPosition>(
    localData.openPositions || [],
    remoteData.openPositions || [],
    (p) => `pos:${String(p.ticker || '').toUpperCase()}`,
    'Vị thế cổ phiếu',
    diffs
  );

  const tradeMerge = mergeArraysById<TradeLogEntry>(
    localData.tradeLog || [],
    remoteData.tradeLog || [],
    (t) => `${t.date}|${t.broker}|${t.ticker}|${t.qty}|${t.buyPrice}|${t.sellPrice}`,
    'Nhật ký giao dịch',
    diffs
  );

  const divMerge = mergeArraysById<DividendEntry>(
    localData.dividends || [],
    remoteData.dividends || [],
    (d) => `${d.date}|${d.ticker}|${d.broker}|${d.type}|${d.shares}|${d.netCash}`,
    'Sổ cổ tức',
    diffs
  );

  const coreMerge = mergeArraysById<ScreenedCoreStock>(
    localData.screenedCore || [],
    remoteData.screenedCore || [],
    (c) => `core:${String(c.ticker || '').toUpperCase()}`,
    'Bộ lọc A+/A Core',
    diffs
  );

  const insightMerge = mergeArraysById<InsightEntry>(
    localData.profile?.insights || [],
    remoteData.profile?.insights || [],
    (ins) => `insight:${ins.id}`,
    'Luận điểm AI',
    diffs
  );

  const localUpdatedAt = localData.meta?.updatedAt || 0;
  const remoteUpdatedAt = remoteData.meta?.updatedAt || 0;
  const localRevision = localData.meta?.revision || 1;
  const remoteRevision = remoteData.meta?.revision || 1;
  const preferLocal = localUpdatedAt >= remoteUpdatedAt;

  const aiLocalNorm = normalizeAiForComparison(localData.ai);
  const aiRemoteNorm = normalizeAiForComparison(remoteData.ai);
  if (stableHash(aiLocalNorm) !== stableHash(aiRemoteNorm)) {
    diffs.push('Cấu hình & API key AI');
  }

  const mergedCandidate: DevicAppData = ensureRecordIds({
    ...(preferLocal ? localData : remoteData),
    ai: mergeAiConfig(localData.ai, remoteData.ai, !preferLocal),
    sync: localData.sync,
    monthlyAssets: monthMerge.merged,
    openPositions: posMerge.merged,
    tradeLog: tradeMerge.merged,
    dividends: divMerge.merged,
    screenedCore: coreMerge.merged.length ? coreMerge.merged : localData.screenedCore || remoteData.screenedCore,
    profile: {
      goals: (preferLocal ? localData.profile?.goals : remoteData.profile?.goals) || localData.profile?.goals || remoteData.profile?.goals || '',
      risk: (preferLocal ? localData.profile?.risk : remoteData.profile?.risk) || localData.profile?.risk || remoteData.profile?.risk || '',
      notes: (preferLocal ? localData.profile?.notes : remoteData.profile?.notes) || localData.profile?.notes || remoteData.profile?.notes || '',
      insights: insightMerge.merged,
    },
    meta: {
      ...localData.meta,
      updatedAt: Date.now(),
      revision: Math.max(localRevision, remoteRevision) + 1,
      baseRevision: Math.max(localRevision, remoteRevision),
      lastSyncedAt: Date.now(),
    },
  });

  const hasContentConflict =
    monthMerge.hadHardConflict ||
    posMerge.hadHardConflict ||
    tradeMerge.hadHardConflict ||
    divMerge.hadHardConflict;

  return {
    localData,
    remoteData,
    mergedCandidate,
    summary: {
      localUpdatedAt,
      remoteUpdatedAt,
      localRevision,
      remoteRevision,
      diffs: diffs.length ? diffs : ['Thay đổi ở thông tin cấu hình hoặc số dư kỳ'],
      autoMergeSafe: !hasContentConflict,
    },
  };
}

export function statesDifferMeaningfully(a: DevicAppData, b: DevicAppData): boolean {
  const stripVolatile = (d: DevicAppData) => {
    const copy = JSON.parse(JSON.stringify(d)) as Record<string, unknown>;
    const normalizedAi = normalizeAiForComparison(d.ai);
    if (normalizedAi) {
      copy.ai = normalizedAi;
    } else {
      delete copy.ai;
    }
    delete copy.sync;
    delete copy.meta;
    return copy;
  };
  return stableHash(stripVolatile(a)) !== stableHash(stripVolatile(b));
}
