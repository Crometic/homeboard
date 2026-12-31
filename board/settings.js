import { FRAMES, isValidLayout } from './layout.js';

// 화면 틀, 테두리, 타이머 소리, 고친 배치. 이 기기에만 저장한다. layouts는 가로 격자, stacks는 폰과 세로 화면의 순서다.
const KEY = 'homeboard.board';
export const BORDERS = [['round', '둥근 카드'], ['wood', '나무 액자'], ['thin', '얇은 선']];
const DEFAULTS = { frame: FRAMES[0].id, border: BORDERS[0][0], auto: false, sound: true, layouts: {}, stacks: {} };

export function readSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

export const saveSettings = (settings) => localStorage.setItem(KEY, JSON.stringify(settings));

export function layoutOf(settings, frameId, minOf, hasMusic = false) {
  const frame = FRAMES.find((item) => item.id === frameId) ?? FRAMES[0];
  const saved = settings.layouts?.[frame.id];
  if (isValidLayout(saved, minOf)) return saved;
  return hasMusic && frame.withMusic ? frame.layout.map((item) => ({ ...item, id: frame.withMusic[item.id] ?? item.id })) : frame.layout;
}
