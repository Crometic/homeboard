import { expiryStatus } from './shelf-life.js';
import { diffDays } from './util.js';

// 제미나이 없이도 되는 기본 추천. 냉장고 재료 이름과 아래 표를 맞춰 본다.
// main의 '달걀|계란'처럼 |로 나눈 것은 같은 재료다. 간장, 소금, 마늘 같은 기본 양념은 적지 않는다.
const RECIPES = [
  ['두부김치', ['두부', '김치']], ['김치찌개', ['김치', '돼지고기|삼겹살|목살|앞다리', '두부']], ['된장찌개', ['두부', '애호박|호박', '된장']],
  ['두부조림', ['두부', '대파|쪽파', '양파']], ['시금치 된장국', ['시금치', '된장', '두부']], ['순두부찌개', ['순두부', '달걀|계란', '바지락|조개']],
  ['달걀말이', ['달걀|계란', '대파|쪽파', '당근']], ['달걀국과 밥', ['달걀|계란', '대파|쪽파']], ['오므라이스', ['달걀|계란', '양파', '당근']],
  ['김치볶음밥', ['김치', '달걀|계란']], ['제육볶음', ['돼지고기|앞다리|목살', '양파', '고추장']], ['돼지고기 숙주볶음', ['돼지고기|삼겹살|앞다리', '숙주']],
  ['삼겹살 구이와 쌈', ['삼겹살', '상추|깻잎']], ['수육', ['앞다리|삼겹살|돼지고기', '대파', '양파']], ['소불고기', ['소고기|쇠고기|불고기', '양파', '버섯']],
  ['소고기 미역국', ['소고기|쇠고기', '미역']], ['소고기 뭇국', ['소고기|쇠고기', '무', '대파']], ['소고기 버섯전골', ['소고기|쇠고기', '버섯', '알배추|청경채']],
  ['카레라이스', ['감자', '당근', '양파']], ['짜장밥', ['돼지고기|다짐육', '양파', '감자']], ['닭볶음탕', ['닭|닭고기|닭다리', '감자', '당근']],
  ['닭가슴살 샐러드', ['닭가슴살', '토마토', '상추|양상추']], ['닭갈비', ['닭|닭고기|닭다리', '양배추', '고구마']], ['닭곰탕', ['닭|닭고기', '대파']],
  ['고등어구이', ['고등어', '무']], ['고등어조림', ['고등어', '무', '대파']], ['갈치조림', ['갈치', '무', '감자']], ['연어 덮밥', ['연어', '양파', '달걀|계란']],
  ['오징어볶음', ['오징어', '양파', '대파']], ['새우볶음밥', ['새우', '달걀|계란', '대파']], ['해물파전', ['오징어|새우', '쪽파|대파', '달걀|계란']],
  ['바지락 칼국수', ['바지락|조개', '칼국수', '애호박|호박']], ['잡채', ['당면', '시금치', '당근']], ['비빔밥', ['시금치', '달걀|계란', '콩나물']],
  ['콩나물국밥', ['콩나물', '달걀|계란', '대파']], ['콩나물불고기', ['콩나물', '돼지고기|앞다리|삼겹살', '양파']], ['버섯덮밥', ['버섯', '양파', '달걀|계란']],
  ['감자수제비', ['감자', '애호박|호박', '밀가루']], ['애호박볶음과 달걀프라이', ['애호박|호박', '달걀|계란']], ['가지덮밥', ['가지', '다짐육|돼지고기', '양파']],
  ['마파두부', ['두부', '다짐육|돼지고기', '대파']], ['토마토 달걀볶음', ['토마토', '달걀|계란', '대파']], ['토마토 파스타', ['토마토', '파스타|스파게티', '양파']],
  ['크림 파스타', ['우유|생크림', '파스타|스파게티', '버섯']], ['함박스테이크', ['다짐육', '양파', '달걀|계란']], ['양배추쌈과 쌈장', ['양배추', '쌈장', '두부']],
  ['만둣국', ['만두', '달걀|계란', '대파']], ['떡국', ['떡|떡국떡', '달걀|계란', '소고기|쇠고기']], ['떡볶이와 어묵탕', ['떡|떡볶이떡', '어묵', '대파']],
  ['부대찌개', ['햄|소시지', '김치', '두부']], ['참치김치찌개', ['참치|참치캔', '김치', '두부']], ['감자조림과 달걀찜', ['감자', '달걀|계란']],
];

// '배추김치'는 김치지만 배추가 아니고, '양파'는 파가 아니다. 그래서 낱말의 끝이 같을 때만 같은 재료로 본다.
const matches = (name, words) => name.split(/[\s,()]+/).some((token) => words.some((word) => (word.length === 1 ? token === word : token.endsWith(word))));

// 기한이 지난 것은 추천 재료로 쓰지 않는다.
export const usableItems = (fridge, today) => fridge.filter((item) => expiryStatus(item, today).level !== 'past');

export function suggestDinners(fridge, today, limit = 3) {
  const items = usableItems(fridge, today);
  const day = diffDays('2026-01-01', today);
  return RECIPES.map(([title, main], index) => {
    const uses = [];
    const missing = [];
    let soon = 0;
    for (const words of main.map((text) => text.split('|'))) {
      const item = items.find((candidate) => !uses.includes(candidate) && matches(candidate.name, words));
      if (!item) { missing.push(words[0]); continue; }
      uses.push(item);
      if (expiryStatus(item, today).level === 'soon') soon += 1;
    }
    // 있는 재료와 기한이 임박한 재료를 우선하고, 점수가 비슷하면 날마다 순서가 바뀐다.
    const turn = ((index * 17 + day * 7) % RECIPES.length) / RECIPES.length;
    return { title, uses: uses.map((item) => item.name), missing, score: uses.length * 2 - missing.length * 2 + soon * 3 + turn };
  }).filter((dinner) => dinner.uses.length).sort((a, b) => b.score - a.score).slice(0, limit).map(({ score, ...dinner }) => dinner);
}

// 서버에는 글자로 저장한다. dinner 목록에서 오늘 마지막으로 정한 것이 오늘 저녁이다.
export const toRow = ({ title, uses, missing }, day) => ({ title: title.slice(0, 40), day, uses: uses.join(', ').slice(0, 200), missing: missing.join(', ').slice(0, 200) });
const split = (text) => (text ? text.split(', ') : []);
export function chosenDinner(rows, today) {
  const row = (rows ?? []).filter((item) => item.day === today).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  return row ? { title: row.title, uses: split(row.uses), missing: split(row.missing) } : null;
}
