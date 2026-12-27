import { el } from '../../shared/util.js';
import { fitRows } from '../fit.js';

export default {
  id: 'shopping',
  title: '장보기',
  min: { w: 6, h: 4 },
  render(body, { data, toggleShopping }) {
    const items = [...(data?.lists.shopping ?? [])].sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
    const rows = items.map((item) => el('li', {}, el('button', {
      class: 'check',
      type: 'button',
      role: 'checkbox',
      'aria-checked': String(Boolean(item.done)),
      onclick: (event) => { event.currentTarget.disabled = true; toggleShopping(item); },
    }, el('span', { class: 'box' }), el('span', { class: 'name' }, item.name, item.qty ? el('span', { class: 'sub' }, ` ${item.qty}`) : null))));
    fitRows(body, rows, { emptyText: '살 것이 없습니다.' });
  },
};
