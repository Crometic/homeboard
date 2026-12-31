// 24칸 x 18줄 격자. 배치는 [{ id, x, y, w, h }] 데이터일 뿐이고, 여기 함수들은 화면 없이 계산만 한다.
export const COLUMNS = 24;
export const ROWS = 18;

// 화면 틀. 사용자가 고친 배치는 settings.js가 틀마다 따로 보관한다.
export const FRAMES = [
  {
    id: 'life',
    title: '생활',
    layout: [
      { id: 'clock', x: 0, y: 0, w: 7, h: 5 },
      { id: 'weather', x: 0, y: 5, w: 7, h: 11 },
      { id: 'events', x: 7, y: 0, w: 9, h: 9 },
      { id: 'memo', x: 7, y: 9, w: 9, h: 7 },
      { id: 'fridge', x: 16, y: 0, w: 8, h: 6 },
      { id: 'shopping', x: 16, y: 6, w: 8, h: 6 },
      { id: 'dinner', x: 16, y: 12, w: 8, h: 4 },
      { id: 'news', x: 0, y: 16, w: 24, h: 2 },
    ],
  },
  {
    id: 'art',
    title: '감상',
    withMusic: { events: 'player' }, // 스포티파이를 연결한 기기에서는 일정 자리에 내 음악을 둔다. 일정은 생활과 사진 틀에 있다.
    layout: [
      { id: 'art', x: 0, y: 0, w: 15, h: 16 },
      { id: 'clock', x: 15, y: 0, w: 9, h: 5 },
      { id: 'music', x: 15, y: 5, w: 9, h: 4 },
      { id: 'events', x: 15, y: 9, w: 9, h: 7 },
      { id: 'news', x: 0, y: 16, w: 24, h: 2 },
    ],
  },
  {
    id: 'photo',
    title: '사진',
    layout: [
      { id: 'photo', x: 0, y: 0, w: 16, h: 18 },
      { id: 'clock', x: 16, y: 0, w: 8, h: 5 },
      { id: 'events', x: 16, y: 5, w: 8, h: 6 },
      { id: 'weather', x: 16, y: 11, w: 8, h: 7 },
    ],
  },
  {
    id: 'kids',
    title: '아이들',
    layout: [
      { id: 'clock', x: 0, y: 0, w: 7, h: 5 },
      { id: 'kid-events', x: 0, y: 5, w: 7, h: 6 },
      { id: 'supplies', x: 0, y: 11, w: 7, h: 7 },
      { id: 'steps', x: 7, y: 0, w: 9, h: 9 },
      { id: 'timer', x: 7, y: 9, w: 9, h: 6 },
      { id: 'photo', x: 16, y: 0, w: 8, h: 7 },
      { id: 'dino', x: 16, y: 7, w: 8, h: 8 },
      { id: 'trip', x: 7, y: 15, w: 17, h: 3 },
    ],
  },
];

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fits = (box, min) => box.w >= min.w && box.h >= min.h;
const area = (box) => box.w * box.h;
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

// 화면 밖으로 나가지 않고 최소 크기보다 작아지지 않게 맞춘다.
function clampBox({ x, y, w, h }, min) {
  const width = clamp(w, min.w, COLUMNS);
  const height = clamp(h, min.h, ROWS);
  return { x: clamp(x, 0, COLUMNS - width), y: clamp(y, 0, ROWS - height), w: width, h: height };
}

// 겹친 위젯을 한쪽에서 줄인다. 최소 크기를 지킬 수 없으면 null.
function trim(item, box, min) {
  const right = item.x + item.w;
  const bottom = item.y + item.h;
  return [
    { ...item, w: box.x - item.x },
    { ...item, x: box.x + box.w, w: right - box.x - box.w },
    { ...item, h: box.y - item.y },
    { ...item, y: box.y + box.h, h: bottom - box.y - box.h },
  ].filter((part) => fits(part, min)).sort((a, b) => area(b) - area(a))[0] ?? null;
}

// id를 box 자리에 놓은 새 배치. 겹치는 위젯은 줄여서 자리를 내고, 안 되면 null.
export function place(layout, id, box, minOf) {
  const target = { id, ...clampBox(box, minOf(id)) };
  const others = layout.filter((item) => item.id !== id).map((item) => (overlaps(item, target) ? trim(item, target, minOf(item.id)) : item));
  return others.includes(null) ? null : [...others, target];
}

// 끌어서 옮기기. 손가락이 다른 위젯 위에 있으면 자리를 맞바꾸고, 아니면 그 자리에 놓는다.
export function move(layout, id, box, pointer, minOf) {
  const self = layout.find((item) => item.id === id);
  const over = layout.find((item) => item.id !== id && overlaps(item, { ...pointer, w: 1, h: 1 }));
  if (over && fits(over, minOf(id)) && fits(self, minOf(over.id))) {
    const swap = { [id]: over, [over.id]: self };
    return layout.map((item) => (swap[item.id] ? { ...swap[item.id], id: item.id } : item));
  }
  return place(layout, id, box, minOf);
}

// 다른 위젯을 가장 적게 줄이는 자리에 최소 크기로 넣는다. 자리가 없으면 null.
export function insert(layout, id, minOf) {
  const total = (items) => items.reduce((sum, item) => sum + area(item), 0);
  let best = null;
  for (let y = 0; y <= ROWS - minOf(id).h; y += 1) {
    for (let x = 0; x <= COLUMNS - minOf(id).w; x += 1) {
      const next = place(layout, id, { x, y, ...minOf(id) }, minOf);
      if (next && (!best || total(next) > total(best))) best = next;
    }
  }
  return best;
}

// 저장된 배치가 망가졌거나 위젯이 없어졌어도 화면이 깨지지 않게 확인한다.
export function isValidLayout(layout, minOf) {
  return Array.isArray(layout) && layout.length > 0 && layout.every((item, index) => item && minOf(item.id)
    && [item.x, item.y, item.w, item.h].every(Number.isInteger)
    && item.x >= 0 && item.y >= 0 && item.x + item.w <= COLUMNS && item.y + item.h <= ROWS
    && fits(item, minOf(item.id))
    && layout.every((other, j) => j <= index || (other && other.id !== item.id && !overlaps(item, other))));
}
