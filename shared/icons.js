// 아이들 화면의 선 그림. 48x48 칸에 직접 그렸다. 이름: 경로들
const PATHS = {
  clothes: ['M17 8 7 13l3 9 5-2v20h18V20l5 2 3-9-10-5c-1 4-4 6-7 6s-6-2-7-6Z'],
  teeth: ['M5 31h34c3 0 4 2 4 4s-1 4-4 4H5Z', 'M7 31v-9h14v9M12 22v9M16 22v9', 'M31 14a3 3 0 1 0 .1 0M39 20a2 2 0 1 0 .1 0'],
  bag: ['M11 20c0-7 5-11 13-11s13 4 13 11v20H11Z', 'M19 9V7c0-3 10-3 10 0v2', 'M16 27h16v13H16ZM16 32h16', 'M11 26H7v10h4M37 26h4v10h-4'],
  shoes: ['M6 16v18h36v-4c0-5-4-6-9-7l-9-7c-2 4-6 5-10 3Z', 'M6 29h36', 'm24 21-3 3M29 24l-3 3'],
  tidy: ['M6 26h16v16H6ZM26 26h16v16H26ZM16 7h16v16H16Z'],
  bath: ['M5 25h38v4c0 6-4 10-10 10H15C9 39 5 35 5 29Z', 'M13 39v3M35 39v3', 'M10 25V11c0-5 8-5 8 0v2', 'M14 14h8', 'M29 17a3 3 0 1 0 .1 0M36 10a2 2 0 1 0 .1 0'],
  book: ['M24 13c-4-4-10-5-18-4v28c8-1 14 0 18 4 4-4 10-5 18-4V9c-8-1-14 0-18 4Z', 'M24 13v28'],
  hands: ['M7 8v22M7 13h20c7 0 11 4 11 10v4H28v-3c0-2-1-3-3-3H7', 'M19 13V6M13 6h12', 'M33 33c-3 4-4 5-4 7a4 4 0 0 0 8 0c0-2-1-3-4-7Z'],
  meal: ['M6 24h36c0 9-6 15-13 15H19C12 39 6 33 6 24Z', 'M17 17c-3-3 3-5 0-9M25 17c-3-3 3-5 0-9M33 17c-3-3 3-5 0-9'],
  toilet: ['M13 6h22v14H13Z', 'M9 20h30v3c0 7-5 11-10 12v7H19v-7C14 34 9 30 9 23Z'],
  sleep: ['M35 30A17 17 0 1 1 20 8a14 14 0 0 0 15 22Z', 'M31 9h9l-9 10h9'],
  help: ['M24 41C12 32 6 26 6 18c0-9 13-12 18-3 5-9 18-6 18 3 0 8-6 14-18 23Z'],
  coat: ['M16 12c-2-11 18-11 16 0-2 5-14 5-16 0Z', 'M16 12 7 16v22h7M32 12l9 4v22h-7', 'M14 18v25h20V18', 'M14 26h20M14 34h20'],
  jacket: ['M18 8 7 13v22h7V21M30 8l11 5v22h-7V21', 'M18 8c1 4 11 4 12 0l4 4v27H14V12Z', 'M24 12v27'],
  hat: ['M9 32c0-13 6-19 15-19s15 6 15 19', 'M6 32h36v8H6Z', 'M24 5a4 4 0 1 1-.1 0'],
  umbrella: ['M5 25C5 14 13 8 24 8s19 6 19 17c-4-4-9-4-12 0-4-4-10-4-14 0-3-4-8-4-12 0Z', 'M24 5v3M24 23v13c0 7 9 7 9 1'],
  boots: ['M12 7h15v18c2 3 13 2 13 10v5H12Z', 'M12 14h15M12 35h28'],
  check: ['m10 25 10 10 19-22'],
  star: ['m24 6 5.5 11.5 12.5 1.7-9.2 8.7 2.3 12.6L24 34.4l-11.1 6.1 2.3-12.6L6 19.2l12.5-1.7Z'],
  trip: ['M5 13c0-2 1-4 4-4h27c3 0 7 7 7 14v12H5Z', 'M5 23h38M17 9v14M29 9v14', 'M14 30a5 5 0 1 0 .1 0M34 30a5 5 0 1 0 .1 0'],
};

// 부모가 순서에 고를 수 있는 그림
export const STEP_ICONS = [
  ['clothes', '옷'], ['teeth', '칫솔'], ['hands', '손 씻기'], ['meal', '밥'], ['toilet', '화장실'], ['bag', '가방'], ['shoes', '신발'],
  ['tidy', '정리'], ['bath', '목욕'], ['book', '책'], ['sleep', '잠'], ['help', '도와주기'],
];

export function svg(tag, props, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, value);
  node.append(...children);
  return node;
}

// 모르는 이름이면 체크 그림을 쓴다. 이름은 옆의 글자가 알려 주므로 그림은 읽지 않게 한다.
export const icon = (name) => svg('svg', { viewBox: '0 0 48 48', class: 'icon', 'aria-hidden': 'true' },
  ...(Object.hasOwn(PATHS, name) ? PATHS[name] : PATHS.check).map((d) => svg('path', { d })));
