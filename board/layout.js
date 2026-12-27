// 24칸 x 18줄 격자. 나중에 저장된 배치로 바꾸더라도 이 모양의 데이터만 있으면 된다.
export const DEFAULT_LAYOUT = [
  { id: 'clock', x: 0, y: 0, w: 7, h: 5 },
  { id: 'weather', x: 0, y: 5, w: 7, h: 13 },
  { id: 'events', x: 7, y: 0, w: 9, h: 10 },
  { id: 'memo', x: 7, y: 10, w: 9, h: 8 },
  { id: 'fridge', x: 16, y: 0, w: 8, h: 9 },
  { id: 'shopping', x: 16, y: 9, w: 8, h: 9 },
];
