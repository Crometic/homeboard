import { dateLabel, el } from '../../shared/util.js';

const CLOSE_MS = 5 * 60_000; // 늘 켜 두는 화면이므로 열어 둔 채 잊어도 보드로 돌아온다.

// 제목 두 줄. 누르면 요약이 열린다. SBS RSS는 개인의 비상업적 이용만 허용하므로 출처를 표시하고 다른 곳에 다시 싣지 않는다.
export default {
  id: 'news',
  title: '',
  name: '뉴스',
  min: { w: 10, h: 2 },
  render(body, { data }) {
    // 예전 서버와 보관된 데이터는 제목 글자만 준다.
    const news = (data?.news ?? []).slice(0, 2).map((item) => (typeof item === 'string' ? { title: item } : item));
    body.append(
      el('span', { class: 'heading' }, news.length ? 'SBS 뉴스' : '뉴스'),
      news.length
        ? el('ul', {}, news.map((item) => el('li', {}, el('button', { type: 'button', class: 'oneline', 'aria-haspopup': 'dialog', onclick: () => openArticle(item) }, item.title))))
        : el('p', { class: 'sub' }, '뉴스를 아직 불러오지 못했습니다.'),
    );
  },
};

// 1분마다 보드를 다시 그려도 닫히지 않도록 위젯 밖에 붙인다.
function openArticle({ title, summary, time, author, link }) {
  const source = ['SBS 뉴스', time && `${dateLabel(time)} ${time.slice(11)}`, author && `${author} 기자`].filter(Boolean).join(' · ');
  const close = () => dialog.close();
  const dialog = el('dialog', {
    class: 'connection article',
    'aria-label': '뉴스 자세히 보기',
    onclose: () => { clearTimeout(timer); dialog.remove(); },
    onclick: (event) => { if (event.target === dialog) close(); }, // 바깥을 눌러도 닫힌다.
  }, el('form', { onsubmit: (event) => event.preventDefault() },
    el('h2', {}, title),
    el('p', { class: 'sub' }, source),
    el('p', { class: 'summary' }, summary || '이 기사는 아직 제목만 받았습니다. 자세한 내용은 SBS 뉴스에서 볼 수 있습니다.'),
    el('div', { class: 'buttons' },
      el('a', { class: 'primary', href: link || 'https://news.sbs.co.kr/', target: '_blank', rel: 'noopener noreferrer' }, link ? '원문 보기' : 'SBS 뉴스 열기'),
      el('button', { type: 'button', autofocus: true, onclick: close }, '닫기')),
  ));
  const timer = setTimeout(close, CLOSE_MS);
  document.body.append(dialog);
  dialog.showModal();
}
