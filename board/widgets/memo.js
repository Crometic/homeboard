import { el } from '../../shared/util.js';
import { fitRows } from '../fit.js';

const LONG = 36; // 이보다 길면 두 칸을 모두 쓴다.

export default {
  id: 'memo',
  title: '메모',
  min: { w: 6, h: 6 },
  render(body, { data }) {
    const memos = [...(data?.lists.memo ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    fitRows(body, memos.map((m) => el('li', { class: m.text.length > LONG ? 'note long' : 'note' }, m.text, m.author ? el('span', { class: 'sub' }, ` ${m.author}`) : null)), {
      emptyText: '폰에서 메모를 남기면 여기에 보입니다.',
      className: 'notes',
    });
  },
};
