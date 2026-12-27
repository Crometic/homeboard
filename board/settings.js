import { FRAMES, isValidLayout } from './layout.js';

// 화면 틀, 테두리, 고친 배치. 이 아이패드에만 저장한다.
const KEY = 'homeboard.board';
export const BORDERS = [['round', '둥근 카드'], ['wood', '나무 액자'], ['thin', '얇은 선']];
const DEFAULTS = { frame: FRAMES[0].id, border: BORDERS[0][0], auto: false, layouts: {} };

export function readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

export const saveSettings = (settings) => localStorage.setItem(KEY, JSON.stringify(settings));

export function layoutOf(settings, frameId, minOf) {
  const frame = FRAMES.find((item) => item.id === frameId) ?? FRAMES[0];
  const saved = settings.layouts?.[frame.id];
  return isValidLayout(saved, minOf) ? saved : frame.layout;
}
