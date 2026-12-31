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

// 지금 보이는 것(current)에서 step만큼 넘기고 그것을 돌려준다.
function moveDaily(kind, items, today, current, step) {
  const index = wrap(items.indexOf(current) + step, items.length);
  skips[kind] = wrap(index - dayNumber(today), items.length);
  try {
    localStorage.setItem(KEY, JSON.stringify(skips));
  } catch (error) {
    console.warn('넘긴 순서를 저장하지 못함', error);
  }
  return items[index];
}

export const nextDaily = (kind, items, today, current) => moveDaily(kind, items, today, current, 1);
// 저절로 넘어간 곡처럼 이미 정해진 것을 오늘 것으로 삼는다.
export const keepDaily = (kind, items, today, current) => moveDaily(kind, items, today, current, 0);
export const prevDaily = (kind, items, today, current) => moveDaily(kind, items, today, current, -1);
