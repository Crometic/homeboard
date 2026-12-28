import { showDialog } from '../../shared/editor.js';
import { dateLabel, el } from '../../shared/util.js';
import { openStory } from '../dialog.js';

// 한 쪽에 같은 언론사 제목 두 개. 옆으로 밀면 다음 쪽이 나온다. 누르면 요약이 열린다.
// 언론사 RSS는 개인의 비상업적 이용만 허용하므로 출처를 표시하고 다른 곳에 다시 싣지 않는다.
const SBS = 'SBS 뉴스';
const HOMES = { [SBS]: 'https://news.sbs.co.kr/', 연합뉴스: 'https://www.yna.co.kr/', 'BBC 코리아': 'https://www.bbc.com/korean' };
const PER_PAGE = 2;
const IDLE_MS = 5 * 60_000;
const TREND_MS = 8000;

let at = 0; // 보던 쪽. 화면을 다시 그려도 지킨다.
let movedAt = 0;

// 언론사가 번갈아 나오게 두 개씩 묶는다.
export function newsPages(news) {
  // 예전 서버와 보관된 데이터는 제목 글자만 주거나 언론사 이름이 없다.
  const items = news.map((item) => ({ source: SBS, ...(typeof item === 'string' ? { title: item } : item) }));
  const pages = [...new Set(items.map(({ source }) => source))].flatMap((source, order) => {
    const own = items.filter((item) => item.source === source);
    return Array.from({ length: Math.ceil(own.length / PER_PAGE) }, (_, turn) => ({ source, turn, order, items: own.slice(turn * PER_PAGE, (turn + 1) * PER_PAGE) }));
  });
  return pages.sort((a, b) => a.turn - b.turn || a.order - b.order);
}

function pager(pages) {
  const node = el('div', { class: pages.length > 1 ? 'pages many' : 'pages' }, pages.map(({ source, items }, index) => el('div', { class: 'sheet' },
    el('span', { class: 'heading' }, source, pages.length > 1 ? el('span', { class: 'sub' }, ` ${index + 1}/${pages.length}`) : null),
    el('ul', {}, items.map((item) => el('li', {}, el('button', { type: 'button', class: 'oneline', 'aria-haspopup': 'dialog', onclick: () => openArticle(item) }, item.title)))))));
  node.addEventListener('scroll', () => {
    if (!node.isConnected || !node.clientWidth) return;
    const next = Math.round(node.scrollLeft / node.clientWidth);
    if (next !== at) { at = next; movedAt = Date.now(); }
  }, { passive: true });
  if (Date.now() - movedAt > IDLE_MS) at = 0; // 넘겨 둔 채 잊으면 첫 소식으로 돌아온다.
  at = Math.min(at, pages.length - 1);
  return node;
}

// 인기 검색어는 하나씩 번갈아 보인다.
let trendNode = null;
let trends = [];
const paintTrend = () => {
  if (!trendNode?.isConnected || !trends.length) return;
  const index = Math.floor(Date.now() / TREND_MS) % trends.length;
  trendNode.replaceChildren(el('span', { class: 'sub' }, `인기 ${index + 1}`), el('span', { class: 'oneline' }, trends[index]));
};
setInterval(paintTrend, TREND_MS);

const searchUrl = (word) => `https://www.google.com/search?q=${encodeURIComponent(word)}`;

function openTrends() {
  const dialog = showDialog({
    label: '인기 검색어',
    name: 'trends',
    idle: IDLE_MS,
    content: el('form', { onsubmit: (event) => event.preventDefault() },
      el('h2', {}, '인기 검색어'),
      el('p', { class: 'sub' }, '구글 급상승 검색어. 누르면 검색 결과가 열립니다.'),
      el('ol', {}, trends.map((word, index) => el('li', {}, el('a', { href: searchUrl(word), target: '_blank', rel: 'noopener noreferrer' }, el('span', { class: 'sub' }, String(index + 1)), word)))),
      el('div', { class: 'buttons' }, el('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => dialog.close() }, '닫기'))),
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}

export default {
  id: 'news',
  title: '',
  name: '뉴스',
  min: { w: 10, h: 2 },
  render(body, { data }) {
    const pages = newsPages(data?.news ?? []);
    trends = data?.trends ?? []; // 예전 서버는 주지 않는다.
    if (pages.length) {
      const node = pager(pages);
      body.append(node);
      trendNode = trends.length ? el('button', { type: 'button', class: 'trend', 'aria-haspopup': 'dialog', 'aria-label': '인기 검색어 모두 보기', onclick: openTrends }) : null;
      if (trendNode) { body.append(trendNode); paintTrend(); }
      node.scrollLeft = at * node.clientWidth;
    } else {
      body.append(el('span', { class: 'heading' }, '뉴스'), el('p', { class: 'sub' }, '뉴스를 아직 불러오지 못했습니다.'));
    }
  },
};

function openArticle({ title, summary, time, author, link, source }) {
  openStory({
    label: '뉴스 자세히 보기',
    title,
    lines: [[source, time && `${dateLabel(time)} ${time.slice(11)}`, author && `${author} 기자`].filter(Boolean).join(' · ')],
    text: summary || `이 기사는 아직 제목만 받았습니다. 자세한 내용은 ${source}에서 볼 수 있습니다.`,
    link: { href: link || HOMES[source] || HOMES[SBS], label: link ? '원문 보기' : `${source} 열기` },
  });
}
