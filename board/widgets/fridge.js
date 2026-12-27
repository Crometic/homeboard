import { expiryStatus, sortByExpiry } from '../../shared/shelf-life.js';
import { el } from '../../shared/util.js';
import { fitRows } from '../fit.js';

export default {
  id: 'fridge',
  title: '냉장고',
  min: { w: 6, h: 4 },
  render(body, { data, today }) {
    const rows = sortByExpiry(data?.lists.fridge ?? [], today).map((item) => {
      const status = expiryStatus(item, today);
      const urgent = status.level === 'past' || status.level === 'soon';
      return el('li', { class: 'row' },
        el('span', {}, item.name, item.qty ? el('span', { class: 'sub' }, ` ${item.qty}`) : null),
        status.label ? el('span', { class: urgent ? 'right pill' : 'right sub' }, status.label) : null);
    });
    fitRows(body, rows, { emptyText: '등록된 식품이 없습니다.' });
  },
};
