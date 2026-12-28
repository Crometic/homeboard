import { ApiError, addDays, toYmd } from './util.js';

// Apps Script 백엔드와 같은 계약을 localStorage로 흉내 낸다: call(action, payload) -> Promise<data>
// 필드 정의는 서버(Schema.gs)가 책임진다. 여기서는 목록 이름과 필수값만 본다.
const DATA_KEY = 'homeboard.demo.data';
const OFFLINE_KEY = 'homeboard.demo.offline';
const REQUIRED = { shopping: 'name', fridge: 'name', memo: 'text', dinner: 'title', kids: 'title' };
const TRASH_DAYS = 7;
const EVENT_DAYS = 7;

function sampleData(now) {
  const today = toYmd(now);
  const stamp = now.toISOString();
  const day = (n) => addDays(today, n);
  const items = (prefix, rows) => rows.map((row, i) => ({ id: `${prefix}${i + 1}`, ...row, createdAt: stamp, updatedAt: stamp, deletedAt: '' }));
  const food = (name, category, boughtAgo, left, extra = {}) => ({
    name, qty: '', category, storage: '냉장', boughtOn: day(-boughtAgo), expiresOn: left === null ? '' : day(left), expirySource: 'auto', ...extra,
  });
  return {
    dinner: [],
    kids: items('k', [
      { kind: 'supply', title: '물통', when: '매일', day: today }, { kind: 'supply', title: '여벌 옷', when: '매일', day: '' },
      { kind: 'supply', title: '낮잠 이불', when: '월', day: '' }, { kind: 'supply', title: '체육복', when: '수,금', day: '' },
      { kind: 'word', title: '할머니 댁', when: '나들이', day: '' },
    ]),
    trends: ['예시 검색어', '주말 날씨', '겨울 축제', '떡국 끓이는 법'],
    news: [
      { title: '예시 뉴스 제목입니다. 눌러 보세요', summary: '제목을 누르면 이렇게 기사 요약이 열립니다. 실제 연결에서는 SBS 뉴스가 보내 주는 첫 문단이 나옵니다. 더 읽고 싶으면 원문 보기를 누르면 됩니다.', time: `${today}T07:30`, author: '예시', link: 'https://news.sbs.co.kr/news/newsMain.do' },
      { title: '실제 연결에서는 여러 언론사 제목이 나옵니다', summary: '뉴스는 한 시간에 한 번 새로 받아 옵니다. 이 글은 연습용 예시입니다.', time: `${today}T07:00`, author: '', link: 'https://news.sbs.co.kr/news/newsMain.do' },
      { source: '연합뉴스', title: '뉴스를 옆으로 밀면 다음 소식이 나옵니다', summary: '한 쪽에 같은 언론사 제목이 두 개씩 나옵니다. 이 글은 연습용 예시입니다.', time: `${today}T07:20`, author: '예시', link: 'https://www.yna.co.kr/' },
      { source: '연합뉴스', title: '옆의 인기 검색어를 누르면 목록이 열립니다', summary: '인기 검색어는 구글 급상승 검색어입니다. 이 글은 연습용 예시입니다.', time: `${today}T07:10`, author: '', link: 'https://www.yna.co.kr/' },
      { source: 'BBC 코리아', title: '세 번째 쪽에는 BBC 코리아 소식이 나옵니다', summary: '이 글은 연습용 예시입니다. 실제 연결에서는 기사 요약이 나옵니다.', time: `${today}T06:30`, author: '', link: 'https://www.bbc.com/korean' },
    ],
    shopping: items('s', [
      { name: '대파', qty: '1단', done: false }, { name: '양파', qty: '1망', done: false }, { name: '우유', qty: '1L', done: false },
      { name: '식빵', qty: '', done: false }, { name: '세탁 세제', qty: '', done: false }, { name: '귤', qty: '한 상자', done: true },
    ]),
    fridge: items('f', [
      food('두부', 'tofu', 3, 0), food('시금치', 'leafy', 3, 2), food('우유', 'milk', 2, 3, { expirySource: 'manual' }),
      food('달걀', 'egg', 12, 9, { qty: '8개' }), food('콩자반 반찬', 'leftover', 5, -1), food('돼지고기 앞다리', 'meat', 4, null, { storage: '냉동' }),
      food('배추김치', 'sauce', 20, null),
    ]),
    memo: items('m', [
      { text: '택배 오면 현관 안쪽에 넣어 주세요', author: '' }, { text: '치과 예약 전화하기', author: '엄마' }, { text: '수요일은 분리수거', author: '' },
    ]),
    events: [
      { id: 'e1', title: '병원 정기검진', start: `${today}T09:30`, end: `${today}T10:30`, allDay: false },
      { id: 'e2', title: '피아노 학원', start: `${today}T16:00`, end: `${today}T17:00`, allDay: false },
      { id: 'e3', title: '가족 저녁 식사', start: `${today}T19:00`, end: `${today}T20:30`, allDay: false },
      { id: 'e4', title: '도서관 책 반납', start: day(1), end: day(2), allDay: true },
      { id: 'e5', title: '송년 모임', start: `${day(3)}T18:30`, end: `${day(3)}T21:00`, allDay: false },
      { id: 'e6', title: '할머니 댁', start: day(5), end: day(7), allDay: true },
    ],
  };
}

export function createDemoAdapter({ storage = localStorage, now = () => new Date() } = {}) {
  const save = (data) => storage.setItem(DATA_KEY, JSON.stringify(data));
  const load = () => {
    const raw = storage.getItem(DATA_KEY);
    if (raw) return { dinner: [], news: [], trends: [], kids: [], ...JSON.parse(raw) }; // 예전 데모 데이터에는 없던 칸
    const data = sampleData(now());
    save(data);
    return data;
  };

  const rowsOf = (data, list) => {
    if (!Object.hasOwn(REQUIRED, list)) throw new ApiError('INVALID', '알 수 없는 목록입니다.');
    return data[list];
  };
  const checkRequired = (list, item) => {
    if (!String(item[REQUIRED[list]] ?? '').trim()) throw new ApiError('INVALID', '내용을 입력해 주세요.');
  };
  const find = (rows, id) => {
    const row = rows.find((r) => r.id === id);
    if (!row) throw new ApiError('INVALID', '이미 없어진 항목입니다.');
    return row;
  };
  const patchRow = (data, { list, id }, patch) => {
    const row = find(rowsOf(data, list), id);
    // 관리 열은 호출한 쪽에서 바꿀 수 없다.
    const { id: _i, createdAt: _c, updatedAt: _u, deletedAt: _d, ...fields } = patch;
    checkRequired(list, { ...row, ...fields });
    return Object.assign(row, fields, { updatedAt: now().toISOString() });
  };

  const checkEvent = ({ title, start, end }) => {
    if (!title?.trim() || !start || !(end > start)) throw new ApiError('INVALID', '제목과 시간을 확인해 주세요.');
  };

  const ACTIONS = {
    'snapshot.get'(data, { trash = false }) {
      const cutoff = now().getTime() - TRASH_DAYS * 86400000;
      const lists = {};
      const deleted = {};
      for (const list of Object.keys(REQUIRED)) {
        data[list] = data[list].filter((r) => !r.deletedAt || Date.parse(r.deletedAt) >= cutoff);
        lists[list] = data[list].filter((r) => !r.deletedAt);
        deleted[list] = data[list].filter((r) => r.deletedAt);
      }
      const today = toYmd(now());
      const until = addDays(today, EVENT_DAYS + 1);
      const events = data.events
        .filter((e) => e.start < until && e.end > today)
        .map((e) => ({ repeats: false, ...e }))
        .sort((a, b) => a.start.localeCompare(b.start));
      return { lists, events, news: data.news, trends: data.trends, ...(trash && { trash: deleted }) };
    },
    'items.add'(data, { list, item }) {
      const rows = rowsOf(data, list);
      checkRequired(list, item);
      if (!item.id) throw new ApiError('INVALID', '항목 번호가 없습니다.');
      const existing = rows.find((r) => r.id === item.id);
      if (existing) return existing; // 재전송
      const stamp = now().toISOString();
      const row = { ...item, createdAt: stamp, updatedAt: stamp, deletedAt: '' };
      rows.push(row);
      return row;
    },
    'items.update': (data, payload) => patchRow(data, payload, payload.patch),
    'items.remove': (data, payload) => Object.assign(patchRow(data, payload, {}), { deletedAt: now().toISOString() }),
    'items.restore': (data, payload) => Object.assign(patchRow(data, payload, {}), { deletedAt: '' }),
    'events.add'(data, { event }) {
      checkEvent(event);
      const existing = data.events.find((e) => e.id === event.id);
      if (existing) return existing;
      data.events.push(event);
      return event;
    },
    'events.update'(data, { id, start, event }) {
      checkEvent(event);
      const at = (time) => data.events.find((e) => e.id === id && e.start === time);
      const found = at(start) ?? at(event.start);
      if (!found) throw new ApiError('INVALID', '그 사이 일정이 바뀌었거나 없어졌습니다. 닫고 다시 열어 주세요.');
      const { title, allDay, end } = event;
      return Object.assign(found, { title: title.trim(), allDay, start: event.start, end });
    },
  };

  return {
    mode: 'demo',
    async call(action, payload = {}) {
      if (storage.getItem(OFFLINE_KEY)) throw new ApiError('NETWORK', '인터넷 연결을 확인해 주세요.');
      if (!Object.hasOwn(ACTIONS, action)) throw new ApiError('INVALID', '지원하지 않는 요청입니다.');
      const data = load();
      const result = ACTIONS[action](data, payload);
      save(data);
      return structuredClone(result);
    },
    // 아래는 데모 화면에서만 쓰는 도구
    reset() { storage.removeItem(DATA_KEY); },
    get offline() { return Boolean(storage.getItem(OFFLINE_KEY)); },
    set offline(on) { on ? storage.setItem(OFFLINE_KEY, '1') : storage.removeItem(OFFLINE_KEY); },
  };
}
