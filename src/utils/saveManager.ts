import type { WorldState } from '../types/game';

export type SaveSlotId = 1 | 2 | 3 | 4 | 5;
export const SAVE_SLOTS: SaveSlotId[] = [1, 2, 3, 4, 5];

const LEGACY_SAVE_KEY = 'futbol_fc_save_v1';
const SLOT_KEY_PREFIX = 'futbol_fc_save_slot_';
const ACTIVE_SLOT_KEY = 'futbol_fc_active_slot_v1';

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

export function migrateLegacySaveIfNeeded(): void {
  try {
    const legacyRaw = localStorage.getItem(LEGACY_SAVE_KEY);
    if (!legacyRaw) return;
    if (!localStorage.getItem(getSlotKey(1))) {
      const parsed = JSON.parse(legacyRaw) as WorldState;
      if (parsed && parsed.clubs && parsed.players && parsed.career) {
        const payload: StoredSave = {
          world: parsed,
          savedAt: new Date().toISOString(),
        };
        localStorage.setItem(getSlotKey(1), JSON.stringify(payload));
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

export function saveSlotWorld(slot: SaveSlotId, world: WorldState): void {
  try {
    const payload: StoredSave = {
      world,
      savedAt: new Date().toISOString(),
    };
    localStorage.setItem(getSlotKey(slot), JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

export function deleteSlotWorld(slot: SaveSlotId): void {
  try {
    localStorage.removeItem(getSlotKey(slot));
  } catch {
    // Ignore storage errors
  }
}

export function getAllSaveSlotSummaries(): Record<SaveSlotId, SaveSlotSummary | null> {
  const result: Record<SaveSlotId, SaveSlotSummary | null> = {
    1: null,
    2: null,
    3: null,
    4: null,
    5: null,
  };

  for (const slot of SAVE_SLOTS) {
    try {
      const raw = localStorage.getItem(getSlotKey(slot));
      if (!raw) continue;
      const parsed = JSON.parse(raw) as StoredSave | WorldState;
      const world = 'world' in parsed ? parsed.world : parsed;
      const savedAt = 'savedAt' in parsed && parsed.savedAt ? parsed.savedAt : '';
      if (!world?.clubs || !world?.players || (!world?.career && !world?.managerCareer)) continue;

      if (world.mode === 'MANAGER' && world.managerCareer) {
        const club = world.clubs[world.managerCareer.clubId];
        if (!club) continue;
        result[slot] = {
          slot,
          playerName: `Mgr. ${world.managerCareer.managerName}`,
          position: 'MGR',
          ovr: club.ovr,
          clubName: club.name,
          season: world.season,
          week: world.currentWeek,
          savedAt,
        };
        continue;
      }

      const user = world.players[world.career.playerId];
      const club = user ? world.clubs[user.clubId] : undefined;
      if (!user || !club) continue;

      result[slot] = {
        slot,
        playerName: user.name,
        position: user.position,
        ovr: user.ovr,
        clubName: club.name,
        season: world.season,
        week: world.currentWeek,
        savedAt,
      };
    } catch {
      // Ignore corrupt slot
    }
  }

  return result;
}
