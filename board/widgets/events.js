import { addDays, el, shortDate, toHm, toYmd } from '../../shared/util.js';
import { fitRows } from '../fit.js';

const timeText = (event) => (event.allDay ? '종일' : event.start.slice(11));
const heading = (text) => el('li', { class: 'heading' }, text);
const row = (event, when, { past, right, onRow }) => onRow(el('li', { class: past ? 'row past' : 'row' },
  el('span', { class: 'when' }, when), el('span', {}, event.title), right ? el('span', { class: 'right sub' }, right) : null), event);

// onRow(줄, 일정): 줄을 눌렀을 때 할 일을 붙여 돌려준다. 아이들 일정 위젯도 함께 쓴다.
export function renderEvents(body, { data, now, today }, events, onRow) {
  if (data && !data.events) {
    body.append(el('p', { class: 'sub' }, '일정을 불러오지 못했습니다.'));
    return;
  }
  const nowText = `${toYmd(now)}T${toHm(now)}`;
  const tomorrow = addDays(today, 1);
  const todays = events.filter((e) => e.start < tomorrow && e.end > today);
  const later = events.filter((e) => e.start >= tomorrow);
  const rows = [
    ...(todays.length ? todays.map((e) => row(e, timeText(e), { past: !e.allDay && e.end <= nowText, onRow })) : [el('li', { class: 'row sub' }, '일정이 없습니다')]),
    ...(later.length ? [heading('다가오는 7일')] : []),
    ...later.map((e) => row(e, shortDate(e.start), { right: e.allDay ? '' : timeText(e), onRow })),
  ];
  fitRows(body, rows, { emptyText: '' });
}

export default {
  id: 'events',
  title: '오늘 일정',
  list: 'events',
  min: { w: 7, h: 5 },
  render(body, ctx) {
    renderEvents(body, ctx, ctx.data?.events ?? [], (node, event) => {
      node.addEventListener('click', (click) => { click.stopPropagation(); ctx.editItem('events', event); });
      return node;
    });
  },
};
