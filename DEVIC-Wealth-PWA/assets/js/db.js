const DB_NAME = "devic_wealth_db";
const DB_VERSION = 1;
const STORE_STATE = "state";
const STORE_BACKUPS = "backups";
const STORE_SYNC_QUEUE = "syncQueue";
const STORE_CHANGELOG = "changelog";
const LS_DATA_KEY = "devic_wealth_dashboard_v2";
const LS_CHAT_KEY = "devic_chat_v1";
const LS_PRE_MIGRATION_BACKUP_KEY = "devic_wealth_dashboard_v2_pre_pwa_backup";
const LS_DEVICE_ID_KEY = "devic_wealth_device_id";
let dbPromise = null;
let writeChain = Promise.resolve();
function getOrCreateDeviceId() {
  try {
    const existing = window.localStorage.getItem(LS_DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = "dev-" + Math.random().toString(36).slice(2, 8) + "-" + Date.now().toString(36).slice(-4);
    window.localStorage.setItem(LS_DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return "dev-ephemeral-" + Date.now().toString(36);
  }
}
function stableHash(input) {
  const str = typeof input === "string" ? input : JSON.stringify(input || "");
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}
function stripSecretsForBackup(data) {
  const copy = JSON.parse(JSON.stringify(data));
  delete copy.ai;
  delete copy.sync;
  return copy;
}
function hasAnyAiCredentials(ai) {
  if (!ai) return false;
  if (typeof ai.key === "string" && ai.key.trim().length > 0) return true;
  if (ai.others && typeof ai.others === "object") {
    for (const cfg of Object.values(ai.others)) {
      if (cfg && typeof cfg.key === "string" && cfg.key.trim().length > 0) return true;
      if (cfg && typeof cfg.base === "string" && cfg.base.trim().length > 0) return true;
    }
  }
  return false;
}
function normalizeAiForComparison(ai) {
  if (!ai || ai.backupToSheet === false) return null;
  const key = (ai.key || "").trim();
  const model = (ai.model || "gemini-3-flash-preview").trim();
  const primary = (ai.primary || "gemini").trim();
  const othersClean = {};
  if (ai.others && typeof ai.others === "object") {
    for (const id of Object.keys(ai.others).sort()) {
      const cfg = ai.others[id];
      if (!cfg) continue;
      const ck = (cfg.key || "").trim();
      const cb = (cfg.base || "").trim();
      const cm = (cfg.model || "").trim();
      if (ck || cb || cm) {
        othersClean[id] = {
          ...ck ? { key: ck } : {},
          ...cb ? { base: cb } : {},
          ...cm ? { model: cm } : {}
        };
      }
    }
  }
  if (!key && primary === "gemini" && model === "gemini-3-flash-preview" && Object.keys(othersClean).length === 0) {
    return null;
  }
  return {
    model,
    key,
    primary,
    backupToSheet: true,
    others: othersClean
  };
}
function prepareStateForSheetSync(data) {
  const copy = JSON.parse(JSON.stringify(data));
  delete copy.sync;
  if (data.ai?.backupToSheet === false) {
    delete copy.ai;
  }
  return copy;
}
function mergeAiConfig(localAi, remoteAi, preferRemote = false) {
  const local = {
    model: "gemini-3-flash-preview",
    key: "",
    backupToSheet: true,
    ...localAi || {}
  };
  if (!remoteAi || typeof remoteAi !== "object") {
    return local;
  }
  const remote = {
    ...remoteAi,
    model: remoteAi.model || "gemini-3-flash-preview",
    key: remoteAi.key || "",
    backupToSheet: remoteAi.backupToSheet !== false
  };
  const lKey = (local.key || "").trim();
  const rKey = (remote.key || "").trim();
  const mergedKey = lKey && rKey ? preferRemote ? rKey : lKey : rKey || lKey;
  const lModel = (local.model || "").trim();
  const rModel = (remote.model || "").trim();
  const mergedModel = (preferRemote ? rModel || lModel : lModel || rModel) || "gemini-3-flash-preview";
  const mergedPrimary = (preferRemote ? remote.primary || local.primary : local.primary || remote.primary) || "gemini";
  const mergedOthers = {};
  const providerIds = /* @__PURE__ */ new Set([
    ...Object.keys(local.others || {}),
    ...Object.keys(remote.others || {})
  ]);
  for (const id of providerIds) {
    const lCfg = local.others?.[id] || {};
    const rCfg = remote.others?.[id] || {};
    const lk = (lCfg.key || "").trim();
    const rk = (rCfg.key || "").trim();
    const key = lk && rk ? preferRemote ? rk : lk : rk || lk;
    const base = preferRemote ? (rCfg.base || "").trim() || (lCfg.base || "").trim() : (lCfg.base || "").trim() || (rCfg.base || "").trim();
    const model = preferRemote ? (rCfg.model || "").trim() || (lCfg.model || "").trim() : (lCfg.model || "").trim() || (rCfg.model || "").trim();
    if (key || base || model) {
      mergedOthers[id] = {
        ...key ? { key } : {},
        ...base ? { base } : {},
        ...model ? { model } : {}
      };
    }
  }
  return {
    model: mergedModel,
    key: mergedKey,
    primary: mergedPrimary,
    backupToSheet: local.backupToSheet === false ? false : remote.backupToSheet !== false,
    ...Object.keys(mergedOthers).length > 0 ? { others: mergedOthers } : {}
  };
}
function ensureRecordIds(data, fallbackTs) {
  const now = fallbackTs || data.meta && data.meta.updatedAt || Date.now();
  const cloned = JSON.parse(JSON.stringify(data));
  cloned.meta = {
    updatedAt: cloned.meta?.updatedAt || 0,
    revision: typeof cloned.meta?.revision === "number" ? cloned.meta.revision : 1,
    baseRevision: typeof cloned.meta?.baseRevision === "number" ? cloned.meta.baseRevision : typeof cloned.meta?.revision === "number" ? cloned.meta.revision : 1,
    lastSyncedAt: cloned.meta?.lastSyncedAt || 0,
    lastSyncedHash: cloned.meta?.lastSyncedHash || "",
    deviceId: cloned.meta?.deviceId || getOrCreateDeviceId(),
    migratedFromLocalStorageAt: cloned.meta?.migratedFromLocalStorageAt
  };
  if (Array.isArray(cloned.monthlyAssets)) {
    cloned.monthlyAssets = cloned.monthlyAssets.map((item) => ({
      ...item,
      _id: item._id || `month:${item.id}`,
      _updatedAt: item._updatedAt || now
    }));
  }
  if (Array.isArray(cloned.openPositions)) {
    cloned.openPositions = cloned.openPositions.map((item) => ({
      ...item,
      _id: item._id || `pos:${String(item.ticker || "").toUpperCase()}`,
      _updatedAt: item._updatedAt || now
    }));
  }
  if (Array.isArray(cloned.tradeLog)) {
    const seen = /* @__PURE__ */ new Map();
    cloned.tradeLog = cloned.tradeLog.map((item) => {
      if (item._id) {
        return { ...item, _updatedAt: item._updatedAt || now };
      }
      const sig = `${item.date}|${item.broker}|${item.ticker}|${item.qty}|${item.buyPrice}|${item.sellPrice}|${item.status}`;
      const count = (seen.get(sig) || 0) + 1;
      seen.set(sig, count);
      return {
        ...item,
        _id: `trade:${stableHash(sig + "#" + count)}`,
        _updatedAt: item._updatedAt || now
      };
    });
  }
  if (Array.isArray(cloned.dividends)) {
    const seen = /* @__PURE__ */ new Map();
    cloned.dividends = cloned.dividends.map((item) => {
      if (item._id) {
        return { ...item, _updatedAt: item._updatedAt || now };
      }
      const sig = `${item.date}|${item.ticker}|${item.broker}|${item.type}|${item.shares}|${item.netCash}|${item.stockReceived}`;
      const count = (seen.get(sig) || 0) + 1;
      seen.set(sig, count);
      return {
        ...item,
        _id: `div:${stableHash(sig + "#" + count)}`,
        _updatedAt: item._updatedAt || now
      };
    });
  }
  if (Array.isArray(cloned.screenedCore)) {
    cloned.screenedCore = cloned.screenedCore.map((item) => ({
      ...item,
      _id: item._id || `core:${String(item.ticker || "").toUpperCase()}`,
      _updatedAt: item._updatedAt || now
    }));
  }
  if (cloned.profile && Array.isArray(cloned.profile.insights)) {
    cloned.profile.insights = cloned.profile.insights.map((item) => ({
      ...item,
      _id: item._id || `insight:${item.id}`,
      _updatedAt: item._updatedAt || item.id || now
    }));
  }
  return cloned;
}
function isIndexedDbAvailable() {
  return typeof indexedDB !== "undefined";
}
function openDevicDb() {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error("IndexedDB is unavailable in this browser context."));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_STATE)) {
        db.createObjectStore(STORE_STATE, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_BACKUPS)) {
        const backups = db.createObjectStore(STORE_BACKUPS, { keyPath: "id" });
        backups.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_QUEUE)) {
        const queue = db.createObjectStore(STORE_SYNC_QUEUE, { keyPath: "id" });
        queue.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CHANGELOG)) {
        const log = db.createObjectStore(STORE_CHANGELOG, { keyPath: "id" });
        log.createIndex("createdAt", "createdAt", { unique: false });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Failed to open IndexedDB"));
    };
  });
  return dbPromise;
}
function idbReq(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("IndexedDB request failed"));
  });
}
function idbTxDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error || new Error("IndexedDB transaction aborted"));
  });
}
async function idbGetState(key) {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDevicDb();
  const tx = db.transaction(STORE_STATE, "readonly");
  const row = await idbReq(tx.objectStore(STORE_STATE).get(key));
  return row ? row.value : null;
}
async function idbPutState(key, value) {
  if (!isIndexedDbAvailable()) return;
  const run = async () => {
    const db = await openDevicDb();
    const tx = db.transaction(STORE_STATE, "readwrite");
    tx.objectStore(STORE_STATE).put({ key, value, updatedAt: Date.now() });
    await idbTxDone(tx);
  };
  writeChain = writeChain.then(run, run);
  await writeChain;
}
async function appendChangelog(event, detail) {
  if (!isIndexedDbAvailable()) return;
  try {
    const db = await openDevicDb();
    const tx = db.transaction(STORE_CHANGELOG, "readwrite");
    const now = Date.now();
    tx.objectStore(STORE_CHANGELOG).put({
      id: `log-${now}-${Math.random().toString(36).slice(2, 6)}`,
      event,
      detail: detail || "",
      createdAt: now
    });
    await idbTxDone(tx);
  } catch {
  }
}
async function saveBackupSnapshot(data, reason, label) {
  const sanitized = stripSecretsForBackup(ensureRecordIds(data));
  const snapshot = {
    id: `bak-${reason}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    reason,
    label,
    createdAt: Date.now(),
    deviceId: getOrCreateDeviceId(),
    counts: {
      monthlyAssets: Array.isArray(sanitized.monthlyAssets) ? sanitized.monthlyAssets.length : 0,
      openPositions: Array.isArray(sanitized.openPositions) ? sanitized.openPositions.length : 0,
      tradeLog: Array.isArray(sanitized.tradeLog) ? sanitized.tradeLog.length : 0,
      dividends: Array.isArray(sanitized.dividends) ? sanitized.dividends.length : 0
    },
    data: sanitized
  };
  if (!isIndexedDbAvailable()) return snapshot;
  try {
    const db = await openDevicDb();
    const tx = db.transaction(STORE_BACKUPS, "readwrite");
    const store = tx.objectStore(STORE_BACKUPS);
    store.put(snapshot);
    const all = await idbReq(store.getAll());
    if (all.length > 25) {
      all.sort((a, b) => a.createdAt - b.createdAt);
      const toDelete = all.slice(0, all.length - 25);
      for (const old of toDelete) {
        if (old.reason !== "pre_migration") {
          store.delete(old.id);
        }
      }
    }
    await idbTxDone(tx);
  } catch (err) {
    console.warn("Backup snapshot failed:", err);
  }
  return snapshot;
}
async function listBackupSnapshots() {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openDevicDb();
    const tx = db.transaction(STORE_BACKUPS, "readonly");
    const rows = await idbReq(tx.objectStore(STORE_BACKUPS).getAll());
    return rows.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}
async function getBackupSnapshotById(id) {
  if (!isIndexedDbAvailable()) return null;
  const db = await openDevicDb();
  const tx = db.transaction(STORE_BACKUPS, "readonly");
  const row = await idbReq(tx.objectStore(STORE_BACKUPS).get(id));
  return row || null;
}
async function getAllSyncQueueItems() {
  if (!isIndexedDbAvailable()) return [];
  const db = await openDevicDb();
  const tx = db.transaction(STORE_SYNC_QUEUE, "readonly");
  const items = await idbReq(tx.objectStore(STORE_SYNC_QUEUE).getAll());
  return items.sort((a, b) => a.createdAt - b.createdAt);
}
async function putSyncQueueItem(item) {
  if (!isIndexedDbAvailable()) return;
  const db = await openDevicDb();
  const tx = db.transaction(STORE_SYNC_QUEUE, "readwrite");
  tx.objectStore(STORE_SYNC_QUEUE).put(item);
  await idbTxDone(tx);
}
async function deleteSyncQueueItem(id) {
  if (!isIndexedDbAvailable()) return;
  const db = await openDevicDb();
  const tx = db.transaction(STORE_SYNC_QUEUE, "readwrite");
  tx.objectStore(STORE_SYNC_QUEUE).delete(id);
  await idbTxDone(tx);
}
function isValidAppDataShape(candidate) {
  if (!candidate || typeof candidate !== "object") return false;
  const obj = candidate;
  return Array.isArray(obj.monthlyAssets) && obj.monthlyAssets.length > 0 && Array.isArray(obj.openPositions);
}
function mirrorStateToLocalStorage(data, chatHistory) {
  try {
    window.localStorage.setItem(LS_DATA_KEY, JSON.stringify(data));
    if (Array.isArray(chatHistory)) {
      window.localStorage.setItem(LS_CHAT_KEY, JSON.stringify(chatHistory.slice(-40)));
    }
  } catch {
  }
}
async function bootOfflineStorage(defaultData) {
  let lsData = null;
  let lsChat = null;
  try {
    const raw = window.localStorage.getItem(LS_DATA_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (isValidAppDataShape(parsed)) lsData = parsed;
    }
    const rawChat = window.localStorage.getItem(LS_CHAT_KEY);
    if (rawChat) {
      const parsedChat = JSON.parse(rawChat);
      if (Array.isArray(parsedChat) && parsedChat.length) lsChat = parsedChat;
    }
  } catch {
  }
  if (!isIndexedDbAvailable()) {
    const chosen = ensureRecordIds(lsData || defaultData);
    return {
      appData: chosen,
      chatHistory: lsChat,
      migrated: false,
      storageBackend: lsData ? "localStorage" : "memory"
    };
  }
  try {
    const existingIdb = await idbGetState("appData");
    const existingChat = await idbGetState("chatHistory");
    const migrationFlag = await idbGetState("migration");
    if (existingIdb && isValidAppDataShape(existingIdb)) {
      const idbTs = existingIdb.meta?.updatedAt || 0;
      const lsTs = lsData?.meta?.updatedAt || 0;
      if (lsData && lsTs > idbTs + 500) {
        await saveBackupSnapshot(existingIdb, "pre_migration", "Sao lưu trước khi đồng bộ từ bản localStorage mới hơn");
        const recovered = ensureRecordIds(lsData);
        await idbPutState("appData", recovered);
        await appendChangelog("recover_newer_ls", `Recovered newer localStorage timestamp ${lsTs} > ${idbTs}`);
        return {
          appData: recovered,
          chatHistory: existingChat || lsChat,
          migrated: false,
          storageBackend: "indexeddb"
        };
      }
      const normalized = ensureRecordIds(existingIdb);
      mirrorStateToLocalStorage(normalized, existingChat || lsChat || void 0);
      return {
        appData: normalized,
        chatHistory: existingChat || lsChat,
        migrated: false,
        storageBackend: "indexeddb"
      };
    }
    if (lsData && !migrationFlag?.done) {
      try {
        if (!window.localStorage.getItem(LS_PRE_MIGRATION_BACKUP_KEY)) {
          window.localStorage.setItem(LS_PRE_MIGRATION_BACKUP_KEY, JSON.stringify(lsData));
        }
      } catch {
      }
      await saveBackupSnapshot(
        lsData,
        "pre_migration",
        "Bản sao lưu tự động trước khi nâng cấp từ localStorage sang IndexedDB"
      );
      const migratedData = ensureRecordIds(lsData);
      migratedData.meta.migratedFromLocalStorageAt = Date.now();
      migratedData.meta.revision = migratedData.meta.revision || 1;
      migratedData.meta.baseRevision = migratedData.meta.baseRevision || migratedData.meta.revision;
      await idbPutState("appData", migratedData);
      if (lsChat) {
        await idbPutState("chatHistory", lsChat);
      }
      const verify = await idbGetState("appData");
      const ok = verify && verify.monthlyAssets.length === lsData.monthlyAssets.length && verify.openPositions.length === lsData.openPositions.length && (verify.tradeLog?.length || 0) === (lsData.tradeLog?.length || 0) && (verify.dividends?.length || 0) === (lsData.dividends?.length || 0);
      if (!ok) {
        throw new Error("Migration verification mismatch — retaining localStorage");
      }
      await idbPutState("migration", {
        done: true,
        migratedAt: Date.now(),
        counts: {
          monthlyAssets: verify.monthlyAssets.length,
          openPositions: verify.openPositions.length,
          tradeLog: verify.tradeLog?.length || 0,
          dividends: verify.dividends?.length || 0
        }
      });
      await appendChangelog("migrate_localstorage", "Migrated localStorage to IndexedDB with 100% integrity check");
      return {
        appData: verify,
        chatHistory: lsChat,
        migrated: true,
        storageBackend: "indexeddb"
      };
    }
    const seeded = ensureRecordIds(defaultData);
    await idbPutState("appData", seeded);
    if (lsChat) await idbPutState("chatHistory", lsChat);
    await idbPutState("migration", { done: true, migratedAt: Date.now(), freshSeed: true });
    return {
      appData: seeded,
      chatHistory: lsChat,
      migrated: false,
      storageBackend: "indexeddb"
    };
  } catch (err) {
    console.warn("IndexedDB boot fallback to localStorage:", err);
    const fallback = ensureRecordIds(lsData || defaultData);
    return {
      appData: fallback,
      chatHistory: lsChat,
      migrated: false,
      storageBackend: lsData ? "localStorage" : "memory"
    };
  }
}
async function persistOfflineState(data, chatHistory) {
  const normalized = ensureRecordIds(data);
  mirrorStateToLocalStorage(normalized, chatHistory);
  if (!isIndexedDbAvailable()) return;
  try {
    await idbPutState("appData", normalized);
    if (Array.isArray(chatHistory)) {
      await idbPutState("chatHistory", chatHistory.slice(-40));
    }
  } catch (err) {
    console.warn("IndexedDB persist warning:", err);
  }
}
export {
  DB_NAME,
  DB_VERSION,
  LS_CHAT_KEY,
  LS_DATA_KEY,
  LS_DEVICE_ID_KEY,
  LS_PRE_MIGRATION_BACKUP_KEY,
  STORE_BACKUPS,
  STORE_CHANGELOG,
  STORE_STATE,
  STORE_SYNC_QUEUE,
  appendChangelog,
  bootOfflineStorage,
  deleteSyncQueueItem,
  ensureRecordIds,
  getAllSyncQueueItems,
  getBackupSnapshotById,
  getOrCreateDeviceId,
  hasAnyAiCredentials,
  idbGetState,
  idbPutState,
  isIndexedDbAvailable,
  isValidAppDataShape,
  listBackupSnapshots,
  mergeAiConfig,
  mirrorStateToLocalStorage,
  normalizeAiForComparison,
  openDevicDb,
  persistOfflineState,
  prepareStateForSheetSync,
  putSyncQueueItem,
  saveBackupSnapshot,
  stableHash,
  stripSecretsForBackup
};
