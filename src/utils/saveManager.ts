import type { WorldState } from '../types/game';

export type SaveSlotId = 1 | 2 | 3 | 4 | 5;
export const SAVE_SLOTS: SaveSlotId[] = [1, 2, 3, 4, 5];

const LEGACY_SAVE_KEY = 'futbol_fc_save_v1';
const SLOT_KEY_PREFIX = 'futbol_fc_save_slot_';
const ACTIVE_SLOT_KEY = 'futbol_fc_active_slot_v1';
const SUMMARIES_KEY = 'futbol_fc_slot_summaries_v1';

const IDB_NAME = 'futbol_fc_saves_db';
const IDB_STORE = 'slots';
const IDB_VERSION = 1;

export interface SaveSlotSummary {
  slot: SaveSlotId;
  playerName: string;
  position: string;
  ovr: number;
  clubName: string;
  season: number;
  week: number;
  savedAt: string;
}

interface StoredSave {
  world: WorldState;
  savedAt: string;
}

function getSlotKey(slot: SaveSlotId): string {
  return `${SLOT_KEY_PREFIX}${slot}`;
}

function openSaveDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function idbGetSlot(slot: SaveSlotId): Promise<StoredSave | null> {
  try {
    const db = await openSaveDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(getSlotKey(slot));
      req.onsuccess = () => resolve((req.result as StoredSave | undefined) ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPutSlot(slot: SaveSlotId, payload: StoredSave): Promise<boolean> {
  try {
    const db = await openSaveDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(payload, getSlotKey(slot));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

async function idbDeleteSlot(slot: SaveSlotId): Promise<void> {
  try {
    const db = await openSaveDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.delete(getSlotKey(slot));
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Ignore IDB errors
  }
}

function buildSummary(slot: SaveSlotId, world: WorldState, savedAt: string): SaveSlotSummary | null {
  if (!world?.clubs || !world?.players || (!world?.career && !world?.managerCareer)) return null;

  if (world.mode === 'MANAGER' && world.managerCareer) {
    const club = world.clubs[world.managerCareer.clubId];
    if (!club) return null;
    return {
      slot,
      playerName: `Mgr. ${world.managerCareer.managerName}`,
      position: 'MGR',
      ovr: club.ovr,
      clubName: club.name,
      season: world.season,
      week: world.currentWeek,
      savedAt,
    };
  }

  const user = world.players[world.career.playerId];
  const club = user ? world.clubs[user.clubId] : undefined;
  if (!user || !club) return null;

  return {
    slot,
    playerName: user.name,
    position: user.position,
    ovr: user.ovr,
    clubName: club.name,
    season: world.season,
    week: world.currentWeek,
    savedAt,
  };
}

function readSummariesCache(): Record<SaveSlotId, SaveSlotSummary | null> {
  const empty: Record<SaveSlotId, SaveSlotSummary | null> = { 1: null, 2: null, 3: null, 4: null, 5: null };
  try {
    const raw = localStorage.getItem(SUMMARIES_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<Record<SaveSlotId, SaveSlotSummary | null>>;
    return {
      1: parsed[1] ?? null,
      2: parsed[2] ?? null,
      3: parsed[3] ?? null,
      4: parsed[4] ?? null,
      5: parsed[5] ?? null,
    };
  } catch {
    return empty;
  }
}

function writeSummaryToCache(slot: SaveSlotId, summary: SaveSlotSummary | null): void {
  try {
    const cache = readSummariesCache();
    cache[slot] = summary;
    localStorage.setItem(SUMMARIES_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage errors
  }
}

export function migrateLegacySaveIfNeeded(): void {
  try {
    const legacyRaw = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!legacyRaw) return;
    if (!localStorage.getItem(getSlotKey(1))) {
      const parsed = JSON.parse(legacyRaw) as WorldState;
      if (parsed && parsed.clubs && parsed.players && parsed.career) {
        const savedAt = new Date().toISOString();
        const payload: StoredSave = { world: parsed, savedAt };
        writeSummaryToCache(1, buildSummary(1, parsed, savedAt));
        void idbPutSlot(1, payload);
        try {
          localStorage.setItem(getSlotKey(1), JSON.stringify(payload));
        } catch {
          // Ignore quota error; IDB has it
        }
      }
    }
    localStorage.removeItem(LEGACY_SAVE_KEY);
  } catch {
    // Ignore storage or JSON errors
  }
}

export function getActiveSlot(): SaveSlotId {
  const raw = localStorage.getItem(ACTIVE_SLOT_KEY);
  if (raw === '2') return 2;
  if (raw === '3') return 3;
  if (raw === '4') return 4;
  if (raw === '5') return 5;
  return 1;
}

export function setActiveSlotStorage(slot: SaveSlotId): void {
  try {
    localStorage.setItem(ACTIVE_SLOT_KEY, String(slot));
  } catch {
    // Ignore storage errors
  }
}

export function loadSlotWorld(slot: SaveSlotId): WorldState | null {
  try {
    const raw = localStorage.getItem(getSlotKey(slot));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSave | WorldState;
    const world = 'world' in parsed ? parsed.world : parsed;
    if (world && world.clubs && world.players && world.career) {
      return world;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadSlotWorldAsync(slot: SaveSlotId): Promise<WorldState | null> {
  const fromIdb = await idbGetSlot(slot);
  if (fromIdb?.world && fromIdb.world.clubs && fromIdb.world.players && fromIdb.world.career) {
    return fromIdb.world;
  }
  const fromLocal = loadSlotWorld(slot);
  if (fromLocal) {
    // Migrate existing localStorage save into IndexedDB
    void idbPutSlot(slot, { world: fromLocal, savedAt: new Date().toISOString() });
    return fromLocal;
  }
  return null;
}

export function saveSlotWorld(slot: SaveSlotId, world: WorldState): void {
  const savedAt = new Date().toISOString();
  const payload: StoredSave = { world, savedAt };

  // 1. Always save lightweight summary (<1 KB) to localStorage for instant slot display
  writeSummaryToCache(slot, buildSummary(slot, world, savedAt));

  // 2. Save full WorldState to IndexedDB (handles large saves without 5MB localStorage quota)
  void idbPutSlot(slot, payload);

  // 3. Best-effort sync to localStorage (remove stale key if quota is exceeded)
  try {
    localStorage.setItem(getSlotKey(slot), JSON.stringify(payload));
  } catch {
    try {
      localStorage.removeItem(getSlotKey(slot));
    } catch {
      // Ignore
    }
  }
}

export function deleteSlotWorld(slot: SaveSlotId): void {
  writeSummaryToCache(slot, null);
  void idbDeleteSlot(slot);
  try {
    localStorage.removeItem(getSlotKey(slot));
  } catch {
    // Ignore storage errors
  }
}

export function getAllSaveSlotSummaries(): Record<SaveSlotId, SaveSlotSummary | null> {
  const result = readSummariesCache();

  for (const slot of SAVE_SLOTS) {
    if (result[slot]) continue;
    try {
      const raw = localStorage.getItem(getSlotKey(slot));
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredSave | WorldState;
      const world = 'world' in parsed ? parsed.world : parsed;
      const savedAt = 'savedAt' in parsed && parsed.savedAt ? parsed.savedAt : '';
      const summary = buildSummary(slot, world, savedAt);
      if (summary) {
        result[slot] = summary;
        writeSummaryToCache(slot, summary);
      }
    } catch {
      // Ignore corrupt slot
    }
  }

  return result;
}
