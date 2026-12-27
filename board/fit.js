import { el } from '../shared/util.js';

// 칸에 들어가는 만큼만(적어도 한 줄은) 보여 주고 나머지는 "외 N개"로 접는다. heading이 true인 줄은 개수에 넣지 않는다.
export function fitRows(body, rows, { emptyText, className = 'rows' }) {
  if (!rows.length) {
    body.append(el('p', { class: 'sub' }, emptyText));
    return;
  }
  const list = el('ul', { class: className }, rows);
  const more = el('p', { class: 'more', hidden: true });
  body.append(list, more);
  const isHeading = (node) => node?.classList.contains('heading');
  let hidden = 0;
  while (list.childElementCount > 1 && list.scrollHeight > list.clientHeight + 1) {
    const last = list.lastElementChild;
    if (!isHeading(last)) hidden += 1;
    last.remove();
    while (isHeading(list.lastElementChild)) list.lastElementChild.remove();
    more.textContent = `외 ${hidden}개`;
    more.hidden = false;
  }
}
