import { isForDay, isPacked, kidRows, sortSupplies } from '../../shared/kids.js';
import { el } from '../../shared/util.js';
import { fitRows } from '../fit.js';
import { hold } from '../hold.js';

export default {
  id: 'supplies',
  title: '준비물',
  list: 'supply',
  hold: true,
  min: { w: 6, h: 4 },
  render(body, { data, today, togglePacked }) {
    const rows = kidRows(data, 'supply');
    if (data && !rows) {
      body.append(el('p', { class: 'sub' }, '서버를 새 버전으로 배포하면 쓸 수 있습니다.'));
      return;
    }
    const items = sortSupplies((rows ?? []).filter((item) => isForDay(item, today)), today);
    const row = (item) => el('li', {}, hold(el('button', {
      class: 'check', type: 'button', role: 'checkbox', 'aria-checked': String(isPacked(item, today)),
    }, el('span', { class: 'box' }), el('span', { class: 'name' }, item.title)), () => togglePacked(item)));
    fitRows(body, items.map(row), { emptyText: '오늘 챙길 것이 없습니다.' });
  },
};
