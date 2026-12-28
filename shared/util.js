// 날짜 문자열은 모두 기기 시간대(한국) 기준 'YYYY-MM-DD' 또는 'YYYY-MM-DDTHH:mm'.

export class ApiError extends Error {
  // code: AUTH | NETWORK | INVALID | SERVER
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const pad = (n) => String(n).padStart(2, '0');
export const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const toHm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function parseYmd(ymd) {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(ymd, n) {
  const d = parseYmd(ymd);
  d.setDate(d.getDate() + n);
  return toYmd(d);
}

export const weekday = (ymd) => WEEKDAYS[parseYmd(ymd).getDay()];

export const diffDays = (from, to) => Math.round((parseYmd(to) - parseYmd(from)) / 86400000);

export function dateLabel(ymd) {
  const d = parseYmd(ymd);
  return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WEEKDAYS[d.getDay()]}요일`;
}

export function shortDate(ymd) {
  const d = parseYmd(ymd);
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]}`;
}

export function newId() {
  // randomUUID는 https/localhost에서만 있으므로 대체 수단을 둔다.
  if (crypto.randomUUID) return crypto.randomUUID();
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// 화면 요소 생성. 문자열은 항상 글자로만 들어간다(innerHTML을 쓰지 않는다).
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false));
  return node;
}

// 시험용 시계: 주소에 ?now=2026-12-28T23:30 을 붙이면 그 시각부터 흐른다.
export function createClock(search = location.search) {
  const start = new Date(new URLSearchParams(search).get('now') ?? NaN);
  const offset = Number.isNaN(start.getTime()) ? 0 : start.getTime() - Date.now();
  return () => new Date(Date.now() + offset);
}
