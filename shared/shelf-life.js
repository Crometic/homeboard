import { addDays, diffDays } from './util.js';

// 냉장 기본 보관일수. 안전을 보장하는 값이 아니라 입력을 줄이기 위한 제안이다.
// fda: FDA Refrigerator & Freezer Storage Chart(2018-03)의 범위 안에서 고른 값
// estimate: 공식 근거를 찾지 못한 임시값. 써 보면서 조정한다.
// 우리말은 뒤에 오는 말이 종류를 정하므로('시금치나물', '김치만두') 가장 뒤에서 끝나는 키워드가,
// 같은 자리에서 끝나면 더 긴 키워드('콩나물' > '나물')가 이긴다.
export const CATEGORIES = [
  { id: 'leftover', label: '반찬·남은 음식', days: 4, basis: 'fda', words: ['반찬', '조림', '볶음', '나물', '찌개', '김치찌개', '국', '카레', '계란말이', '계란찜', '샐러드', '무침', '전', '불고기'] },
  { id: 'none', label: '기타', days: null, words: ['식빵', '빵', '떡', '아이스크림', '음료', '주스', '통조림', '캔', '참치캔', '치즈', '버터', '햄', '소시지', '베이컨', '어묵', '만두', '두유'] },
  { id: 'sauce', label: '김치·소스', days: null, words: ['김치', '깍두기', '고추장', '된장', '간장', '쌈장', '케첩', '마요네즈', '소스', '잼', '딸기잼', '드레싱'] },
  { id: 'ground', label: '다짐육·닭고기', days: 2, basis: 'fda', words: ['다짐육', '다진고기', '간고기', '닭', '닭고기', '닭가슴살', '닭다리', '오리고기'] },
  { id: 'meat', label: '덩어리 고기', days: 3, basis: 'fda', words: ['소고기', '쇠고기', '돼지고기', '삼겹살', '목살', '앞다리', '등심', '안심', '갈비', '스테이크', '고기'] },
  { id: 'fish', label: '생선·해산물', days: 2, basis: 'fda', words: ['생선', '고등어', '갈치', '연어', '오징어', '새우', '조개', '굴', '바지락', '회', '낙지', '문어', '동태', '대구'] },
  { id: 'egg', label: '달걀', days: 21, basis: 'fda', words: ['달걀', '계란', '유정란'] },
  { id: 'tofu', label: '두부', days: 3, basis: 'estimate', words: ['두부', '순두부', '콩나물', '숙주'] },
  { id: 'milk', label: '우유·유제품', days: 5, basis: 'estimate', words: ['우유', '생크림', '요거트', '요구르트'] },
  { id: 'leafy', label: '잎채소·버섯', days: 5, basis: 'estimate', words: ['시금치', '상추', '깻잎', '배추', '양배추', '부추', '대파', '쪽파', '파', '브로콜리', '버섯', '오이', '호박', '애호박', '고추', '파프리카', '가지', '미나리', '쑥갓', '청경채'] },
  { id: 'root', label: '뿌리채소', days: 14, basis: 'estimate', words: ['무', '당근', '감자', '고구마', '양파', '마늘', '생강', '연근', '우엉', '비트'] },
  { id: 'fruit', label: '과일', days: 7, basis: 'estimate', words: ['과일', '사과', '배', '귤', '감', '딸기', '포도', '바나나', '블루베리', '키위', '토마토', '수박', '참외', '복숭아', '오렌지', '레몬', '파인애플'] },
];

export const STORAGES = ['냉장', '냉동', '실온'];
export const SOON_DAYS = 3;

export const categoryById = (id) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES.find((c) => c.id === 'none');

export function guessCategory(name) {
  const words = name.trim().split(/[\s,()]+/);
  let best = { id: 'none', end: 0, length: 0 };
  for (const category of CATEGORIES) {
    for (const key of category.words) {
      // 한 글자 키워드('무', '배')는 '나무', '배추'에 잘못 걸리므로 단어 전체가 같을 때만 인정한다.
      if (key.length === 1 ? !words.includes(key) : !name.includes(key)) continue;
      const end = name.lastIndexOf(key) + key.length;
      if (end > best.end || (end === best.end && key.length > best.length)) best = { id: category.id, end, length: key.length };
    }
  }
  return best.id;
}

export function suggestExpiry({ category, storage, boughtOn }) {
  const { days } = categoryById(category);
  return storage === '냉장' && days && boughtOn ? addDays(boughtOn, days) : '';
}

// level: past | soon | ok | none
export function expiryStatus(item, today) {
  if (!item.expiresOn) return { level: 'none', days: Infinity, label: item.storage === '냉장' ? '' : item.storage ?? '' };
  const days = diffDays(today, item.expiresOn);
  const about = item.expirySource === 'auto' ? '약 ' : '';
  if (days < 0) return { level: 'past', days, label: '기한 지남' };
  if (days === 0) return { level: 'soon', days, label: item.expirySource === 'auto' ? '오늘쯤까지' : '오늘까지' };
  return { level: days <= SOON_DAYS ? 'soon' : 'ok', days, label: `${about}${days}일 남음` };
}

export function sortByExpiry(items, today) {
  const key = (item) => expiryStatus(item, today).days;
  return [...items].sort((a, b) => {
    const [x, y] = [key(a), key(b)];
    return x === y ? a.name.localeCompare(b.name, 'ko') : x < y ? -1 : 1;
  });
}
