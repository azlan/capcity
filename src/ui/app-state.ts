import * as S from '../sim/index.js';
import type { GameState } from '../sim/index.js';

export const SAVE_KEY = 'capcity-save-v1';

function loadState(): any {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !Array.isArray(s.facilities) || !s.pool) return null;
    s.facilities.forEach((f, i) => { f.id = 'fx' + Date.now().toString(36) + '_' + i; });
    s.salePops = [];
    S.ensurePhase2State(s);
    return s;
  } catch (e) { return null; }
}

export interface UiState {
  game: GameState; speedIdx: number; selectedBuildIdx: number | null;
  selectedFacilityId: string | null; selectedTile: { x: number; y: number } | null;
  hoverTile: { x: number; y: number } | null; buildFilter: string; currentCity: number;
  lastTickAt: number; endShown: boolean; pops: { px: number; py: number; text: string; born: number }[];
}
export const G: UiState = {
  game: loadState() || S.createState(),
  speedIdx: 1,
  selectedBuildIdx: null,
  selectedFacilityId: null,
  selectedTile: null,
  hoverTile: null,
  buildFilter: 'all',
  currentCity: 0,
  lastTickAt: performance.now(),
  endShown: false,
  pops: [],
};
