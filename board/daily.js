import { diffDays } from '../shared/util.js';

// 날마다 목록에서 하나씩 차례로 고른다. "다음"을 누른 만큼(skip)을 이 기기에 저장해 두므로,
// 새로고침해도 넘긴 것이 그대로 나오고 내일은 그다음 것이 나온다.
const KEY = 'homeboard.daily';
const wrap = (number, length) => ((number % length) + length) % length;

function readSkips() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    return {};
  }
}
const skips = readSkips(); // 저장이 막혀도 화면을 닫을 때까지는 넘긴 것이 남는다.

const dayNumber = (today) => diffDays('2026-01-01', today);
const skipOf = (kind) => (Number.isInteger(skips[kind]) ? skips[kind] : 0);

export const pickDaily = (kind, items, today) => items[wrap(dayNumber(today) + skipOf(kind), items.length)];

// 지금 보이는 것(current)의 다음으로 넘기고 그것을 돌려준다.
export function nextDaily(kind, items, today, current) {
  const index = wrap(items.indexOf(current) + 1, items.length);
  skips[kind] = wrap(index - dayNumber(today), items.length);
  try {
    localStorage.setItem(KEY, JSON.stringify(skips));
  } catch (error) {
    console.warn('넘긴 순서를 저장하지 못함', error);
  }
  return items[index];
}
