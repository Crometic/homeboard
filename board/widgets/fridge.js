import { expiryStatus, sortByExpiry } from '../../shared/shelf-life.js';
import { el } from '../../shared/util.js';
import { fitRows } from '../fit.js';

export default {
  id: 'fridge',
  title: '냉장고',
  list: 'fridge',
  min: { w: 6, h: 4 },
  render(body, { data, today }) {
    const items = sortByExpiry(data?.lists.fridge ?? [], today);
    const isPast = (item) => expiryStatus(item, today).level === 'past';
    const rows = items.filter((item) => !isPast(item)).map((item) => {
      const status = expiryStatus(item, today);
      return el('li', { class: 'row' },
        el('span', {}, item.name, item.qty ? el('span', { class: 'sub' }, ` ${item.qty}`) : null),
        status.label ? el('span', { class: status.level === 'soon' ? 'right pill' : 'right sub' }, status.label) : null);
    });
    // 기한 지난 것은 한 줄로 묶어, 곧 먹어야 할 것이 가려지지 않게 한다.
    const past = items.filter(isPast);
    if (past.length) {
      rows.unshift(el('li', { class: 'row past' },
        el('span', { class: 'oneline' }, past.map((item) => item.name).join(', ')),
        el('span', { class: 'right pill expired' }, past.length > 1 ? `기한 지남 ${past.length}` : '기한 지남')));
    }
    fitRows(body, rows, { emptyText: '등록된 식품이 없습니다.' });
  },
};
