import { CATEGORIES, STORAGES, guessCategory, suggestExpiry } from '../shared/shelf-life.js';
import { addDays } from '../shared/util.js';
import { serialToYmd } from './sheet-file.js';

// 표의 줄을 냉장고 항목으로 바꾼다. 각 열의 첫 이름이 양식(tools/build_templates.py)에 쓰는 이름이고 나머지도 알아듣는다.
const COLUMNS = {
  name: ['식품', '이름', '재료', '식품명', '재료명', '품명'],
  qty: ['수량', '양', '개수'],
  category: ['종류', '분류', '카테고리'],
  storage: ['보관', '보관장소', '보관방법'],
  boughtOn: ['산날', '산날짜', '구입일', '구매일'],
  expiresOn: ['먹어야할날짜', '유통기한', '소비기한', '기한'],
};
const MAX_ROWS = 200;
const EXAMPLE = /^[(（]예[)）]/; // CSV 양식에 들어 있는 보기 줄

const squeeze = (text) => text.replace(/[(（].*$/, '').replace(/[\s·*]/g, '');
const plain = (name) => name.replace(/\s/g, '').toLowerCase();
export const sameName = (a, b) => plain(a) === plain(b);

function readDate(text) {
  if (/^\d{5}(\.\d+)?$/.test(text)) return serialToYmd(Number(text));
  const match = /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*[.일]?(?:\s.*)?$/.exec(text) ?? /^(20\d{2})(\d{2})(\d{2})$/.exec(text);
  if (!match) return null;
  const ymd = [match[1], match[2].padStart(2, '0'), match[3].padStart(2, '0')].join('-');
  return addDays(ymd, 0) === ymd ? ymd : null; // 2월 30일처럼 없는 날짜를 거른다.
}

const findCategory = (text) => CATEGORIES.find(({ label }) => [label, ...label.split('·')].some((name) => squeeze(name) === squeeze(text)));

function findTable(sheets) {
  for (const { rows } of sheets) {
    for (const [index, { cells }] of rows.slice(0, 10).entries()) {
      const at = {};
      for (const [key, names] of Object.entries(COLUMNS)) {
        const column = cells.findIndex((cell) => names.includes(squeeze(cell)));
        if (column >= 0) at[key] = column;
      }
      if ('name' in at) return { at, rows: rows.slice(index + 1) };
    }
  }
  throw new Error('"식품" 칸을 찾지 못했습니다. 양식 파일을 받아 그 안에 적어 주세요.');
}

// 결과: { foods: [{ number, item, given }], wrong: [{ number, name, problems }] }
// given은 파일에 실제로 적혀 있던 칸이다. 이미 있는 항목을 고칠 때는 이 칸만 바꾼다.
export function readFoods(sheets, today) {
  const { at, rows } = findTable(sheets);
  const foods = [];
  const wrong = [];
  for (const { number, cells } of rows) {
    const raw = {};
    for (const key of Object.keys(COLUMNS)) raw[key] = (cells[at[key]] ?? '').replace(/\s+/g, ' ').trim();
    if (!Object.values(raw).some(Boolean) || EXAMPLE.test(raw.name)) continue;

    const problems = [];
    if (!raw.name) problems.push('식품 이름이 없습니다');
    if (raw.name.length > 40) problems.push('이름이 40자를 넘습니다');
    if (raw.qty.length > 15) problems.push('수량이 15자를 넘습니다');
    // 엑셀은 1/2을 1월 2일로 바꾼다.
    if (/^\d{4}-\d{2}-\d{2}$|^\d+월\s*\d+일$/.test(raw.qty)) problems.push('수량이 날짜로 바뀌었습니다. "1/2개"처럼 단위를 붙여 주세요');
    const category = raw.category ? findCategory(raw.category)?.id : guessCategory(raw.name);
    if (!category) problems.push(`모르는 종류입니다: ${raw.category}`);
    const storage = raw.storage || STORAGES[0];
    if (!STORAGES.includes(storage)) problems.push(`보관은 ${STORAGES.join(', ')} 중에서 적어 주세요`);
    const boughtOn = raw.boughtOn ? readDate(raw.boughtOn) : today;
    if (!boughtOn) problems.push(`산 날을 읽지 못했습니다: ${raw.boughtOn}`);
    const manual = Boolean(raw.expiresOn);
    const written = manual && raw.expiresOn !== '없음' ? readDate(raw.expiresOn) : '';
    if (written === null) problems.push(`먹어야 할 날짜를 읽지 못했습니다: ${raw.expiresOn}`);
    if (written && raw.boughtOn && boughtOn && written < boughtOn) problems.push('먹어야 할 날짜가 산 날보다 빠릅니다');

    if (problems.length) {
      wrong.push({ number, name: raw.name, problems });
      continue;
    }
    const expiresOn = manual ? written : suggestExpiry({ category, storage, boughtOn });
    foods.push({
      number,
      item: { name: raw.name, qty: raw.qty, category, storage, boughtOn, expiresOn, expirySource: manual ? 'manual' : 'auto' },
      given: Object.keys(raw).filter((key) => raw[key] && key !== 'name'),
    });
  }
  if (foods.length + wrong.length > MAX_ROWS) throw new Error(`한 번에 ${MAX_ROWS}줄까지 올릴 수 있습니다. 파일을 나눠 주세요.`);
  return { foods, wrong };
}

export function patchOf({ item, given }) {
  const patch = Object.fromEntries(given.map((key) => [key, item[key]]));
  return given.includes('expiresOn') ? { ...patch, expirySource: 'manual' } : patch;
}
