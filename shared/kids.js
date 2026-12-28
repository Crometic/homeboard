import { addDays, diffDays, toHm, toYmd, weekday } from './util.js';

// 아이들 화면의 계산. 화면 요소는 만들지 않는다. 시트의 kids 탭 한 줄은 kind로 나뉜다.
// supply(준비물): title, when('매일' 또는 '월,수'), day(마지막으로 챙긴 날)
// step(오늘 순서): title, when('아침' | '저녁'), icon, minutes(타이머, 없으면 ''), sort(차례)
// word(일정 고르는 말): title, when('일정' | '나들이')
export const EVERY_DAY = '매일';
export const SLOTS = ['아침', '저녁'];
export const WORD_KINDS = ['일정', '나들이'];
export const MAX_STEPS = 6; // 보드 한 칸에 아이가 누르기 좋은 크기로 들어가는 수
export const MAX_NIGHTS = 7; // 서버가 주는 일정의 범위와 같다.
export const EVENT_WORDS = { 일정: ['어린이집', '소아과', '예방접종', '검진'], 나들이: ['나들이', '소풍', '여행'] };
const NIGHTS = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱'];

const step = (when, sort, icon, title, minutes = '') => ({ kind: 'step', when, sort, icon, title, minutes });
export const DEFAULT_STEPS = [
  step('아침', '1', 'clothes', '옷 입기'), step('아침', '2', 'teeth', '양치', '2'), step('아침', '3', 'bag', '가방'), step('아침', '4', 'shoes', '신발'),
  step('저녁', '1', 'tidy', '정리', '5'), step('저녁', '2', 'bath', '목욕'), step('저녁', '3', 'teeth', '양치', '2'), step('저녁', '4', 'book', '책 읽기'),
];

// 예전 서버는 kids를 보내지 않는다. 그때는 null.
export const kidRows = (data, kind) => data?.lists.kids?.filter((row) => row.kind === kind) ?? null;

export const isForDay = (supply, today) => supply.when === EVERY_DAY || supply.when.split(',').includes(weekday(today));
export const isPacked = (supply, today) => supply.day === today;
export const packPatch = (packed, today) => ({ day: packed ? today : '' });
export const sortSupplies = (rows, today) => [...rows].sort((a, b) => Number(isPacked(a, today)) - Number(isPacked(b, today)) || a.createdAt.localeCompare(b.createdAt));

export const hasOwnSteps = (data) => Boolean(kidRows(data, 'step')?.length);

// 부모가 정한 순서가 하나도 없으면 기본 순서를 보여 준다.
export function stepsOf(data, slot) {
  const rows = hasOwnSteps(data) ? kidRows(data, 'step') : DEFAULT_STEPS.map((item, index) => ({ id: `basic${index}`, createdAt: '', ...item }));
  return rows.filter((item) => item.when === slot).sort((a, b) => Number(a.sort) - Number(b.sort) || a.createdAt.localeCompare(b.createdAt));
}

// 아침 5~11시, 저녁 17~22시. 그 밖에는 다음 묶음을 미리 보여 주기만 한다.
export function slotAt(now) {
  const hour = now.getHours();
  if (hour >= 5 && hour < 11) return { slot: '아침', active: true };
  if (hour >= 17 && hour < 22) return { slot: '저녁', active: true };
  return { slot: hour >= 11 && hour < 17 ? '저녁' : '아침', active: false };
}

// 옷 입기 카드에 붙일 [그림, 이름]. 오늘 예보가 없으면 빈 목록이다.
export function outfit(weather, today) {
  const day = weather?.days.find(({ date }) => date === today);
  if (!day) return [];
  const { temp } = weather;
  return [
    ...(temp <= 5 ? [['coat', '두꺼운 겉옷'], ['hat', '모자']] : temp <= 16 ? [['jacket', '겉옷']] : []),
    ...(day.rain >= 50 ? [['umbrella', '우산']] : []),
    ...(day.sky === '눈' ? [['boots', '장화']] : []),
  ];
}

const wordsOf = (data, when) => [...EVENT_WORDS[when], ...(kidRows(data, 'word') ?? []).filter((row) => row.when === when).map((row) => row.title)];
const matches = (event, words) => words.some((word) => event.title.includes(word));

export const kidEvents = (data) => {
  const words = WORD_KINDS.flatMap((when) => wordsOf(data, when));
  return (data?.events ?? []).filter((event) => matches(event, words));
};

// 가장 가까운 나들이까지 남은 밤의 수. 없으면 null, 당일은 0. 여러 날이면 첫날까지만 센다.
export function nightsToTrip(data, now) {
  const today = toYmd(now);
  const nowText = `${today}T${toHm(now)}`;
  const words = wordsOf(data, '나들이');
  const nights = (data?.events ?? [])
    .filter((event) => event.start >= today && event.end > nowText && event.start < addDays(today, MAX_NIGHTS + 1) && matches(event, words))
    .map((event) => diffDays(today, event.start));
  return nights.length ? Math.min(...nights) : null;
}
export const nightsText = (nights) => (nights ? `${NIGHTS[nights]} 밤 자면 나들이` : '오늘 나들이 가요');

// 타이머 { start(ms), minutes }. 끝난 뒤 1분 동안 "다 됐어요"를 보이고 사라진다.
const AFTER_MS = 60_000;
export function timerAt(timer, time) {
  if (!timer) return null;
  const total = timer.minutes * 60_000;
  const left = timer.start + total - time;
  if (left <= -AFTER_MS || left > total + 1000) return null; // 다 끝났거나 기기 시계가 뒤로 간 경우
  return { done: left <= 0, part: Math.min(Math.max(left / total, 0), 1), minutes: Math.max(Math.ceil(left / 60_000), 0) };
}
