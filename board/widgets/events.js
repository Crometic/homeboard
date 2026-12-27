import { addDays, el, shortDate, toHm, toYmd } from '../../shared/util.js';
import { fitRows } from '../fit.js';

const timeText = (event) => (event.allDay ? '종일' : event.start.slice(11));
const heading = (text) => el('li', { class: 'heading' }, text);
const row = (event, when, { past, right, open }) => el('li', { class: past ? 'row past' : 'row', onclick: (click) => { click.stopPropagation(); open('events', event); } },
  el('span', { class: 'when' }, when), el('span', {}, event.title), right ? el('span', { class: 'right sub' }, right) : null);

export default {
  id: 'events',
  title: '오늘 일정',
  list: 'events',
  min: { w: 7, h: 5 },
  render(body, { data, now, today, editItem: open }) {
    if (data && !data.events) {
      body.append(el('p', { class: 'sub' }, '일정을 불러오지 못했습니다.'));
      return;
    }
    const events = data?.events ?? [];
    const nowText = `${toYmd(now)}T${toHm(now)}`;
    const tomorrow = addDays(today, 1);
    const todays = events.filter((e) => e.start < tomorrow && e.end > today);
    const later = events.filter((e) => e.start >= tomorrow);
    const rows = [
      ...(todays.length ? todays.map((e) => row(e, timeText(e), { past: !e.allDay && e.end <= nowText, open })) : [el('li', { class: 'row sub' }, '일정이 없습니다')]),
      ...(later.length ? [heading('다가오는 7일')] : []),
      ...later.map((e) => row(e, shortDate(e.start), { right: e.allDay ? '' : timeText(e), open })),
    ];
    fitRows(body, rows, { emptyText: '' });
  },
};
