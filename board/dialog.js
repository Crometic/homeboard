import { el } from '../shared/util.js';

const CLOSE_MS = 5 * 60_000; // 늘 켜 두는 화면이므로 열어 둔 채 잊어도 보드로 돌아온다.

// 뉴스와 그림의 자세한 설명 창. 1분마다 보드를 다시 그려도 닫히지 않도록 위젯 밖에 붙인다.
// lines: 제목 아래 작은 글씨, text: 본문, link: {href, label}이 있으면 새 창으로 여는 단추, more: 본문 아래 작은 링크
export function openStory({ label, title, lines, text, link, more }) {
  const close = () => dialog.close();
  const dialog = el('dialog', {
    class: 'connection article',
    'aria-label': label,
    onclose: () => { clearTimeout(timer); dialog.remove(); },
    onclick: (event) => { if (event.target === dialog) close(); }, // 바깥을 눌러도 닫힌다.
  }, el('form', { onsubmit: (event) => event.preventDefault() },
    el('h2', {}, title),
    lines.map((line) => el('p', { class: 'sub' }, line)),
    el('p', { class: 'summary' }, text),
    more && el('a', { class: 'more-link', href: more.href, target: '_blank', rel: 'noopener noreferrer' }, more.label),
    el('div', { class: 'buttons' },
      link && el('a', { class: 'primary', href: link.href, target: '_blank', rel: 'noopener noreferrer', onclick: link.onclick }, link.label),
      el('button', { type: 'button', class: link ? '' : 'primary', autofocus: true, onclick: close }, '닫기')),
  ));
  const timer = setTimeout(close, CLOSE_MS);
  document.body.append(dialog);
  dialog.showModal();
}
