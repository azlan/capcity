import * as S from '../sim/index.js';
import type { GameState } from '../sim/index.js';

export const SAVE_KEY = 'capcity-save-v1';

function backupSave(raw: string): void { try { localStorage.setItem(SAVE_KEY + '.bak', raw); } catch { /* ignore */ } }
function loadState(): { state: any; rev: number } | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    let parsed: any;
    try { parsed = JSON.parse(raw); } catch { backupSave(raw); return null; }
    const isEnvelope = parsed && typeof parsed === 'object' && 'state' in parsed && 'rev' in parsed;
    const st = isEnvelope ? parsed.state : parsed;
    const rev = isEnvelope ? (parsed.rev || 0) : 0;
    if (!st || !Array.isArray(st.facilities) || !st.pool) { backupSave(raw); return null; }
    st.facilities.forEach((f: any, i: number) => { f.id = 'fx' + Date.now().toString(36) + '_' + i; });
    st.salePops = [];
    S.ensurePhase2State(st);
    if (typeof st.cash !== 'number' || !isFinite(st.cash) || typeof st.day !== 'number' || !st.pool.wheat) { backupSave(raw); return null; }
    return { state: st, rev };
  } catch (e) { if (raw) backupSave(raw); return null; }
}

const loadedSave = loadState();
export interface UiState {
  game: GameState; saveRev: number; speedIdx: number; selectedBuildIdx: number | null;
  selectedFacilityId: string | null; selectedTile: { x: number; y: number } | null;
  hoverTile: { x: number; y: number } | null; buildFilter: string; currentCity: number; mineOnly: boolean;
  lastTickAt: number; endShown: boolean; page: 'city' | 'global';
  globalSort: string; globalSector: string; globalQuery: string; openStockId: string | null; globalBuyPct: Record<string, number>; pops: { facilityId: string; text: string; born: number }[];
}
export const G: UiState = {
  game: loadedSave ? loadedSave.state : S.createState(),
  saveRev: loadedSave ? loadedSave.rev : 0,
  speedIdx: 1,
  selectedBuildIdx: null,
  selectedFacilityId: null,
  selectedTile: null,
  hoverTile: null,
  buildFilter: 'all',
  mineOnly: false,
  currentCity: 0,
  lastTickAt: performance.now(),
  endShown: false,
  page: 'city',
  globalSort: 'default', globalSector: 'All', globalQuery: '', openStockId: null, globalBuyPct: {},
  pops: [],
};
