import { el } from '../../shared/util.js';
import { fitRows } from '../fit.js';

const LONG = 36; // 이보다 길면 두 칸을 모두 쓴다.

export default {
  id: 'memo',
  title: '메모',
  list: 'memo',
  min: { w: 6, h: 6 },
  render(body, { data, editItem }) {
    const memos = [...(data?.lists.memo ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    fitRows(body, memos.map((m) => el('li', { class: m.text.length > LONG ? 'note long' : 'note', onclick: (event) => { event.stopPropagation(); editItem('memo', m); } }, el('span', { class: 'clamp' }, m.text), m.author ? el('span', { class: 'sub' }, ` ${m.author}`) : null)), {
      emptyText: '여기를 누르거나 폰에서 메모를 남기세요.',
      className: 'notes',
    });
    // 메모 하나가 칸보다 길면 끝을 '…'으로 줄인다.
    const list = body.querySelector('.notes');
    const text = list?.querySelector('.clamp');
    for (let lines = 8; text && lines > 1 && list.scrollHeight > list.clientHeight + 1; lines -= 1) text.style.webkitLineClamp = lines;
  },
};
