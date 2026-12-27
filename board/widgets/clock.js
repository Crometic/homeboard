import { dateLabel, el, toHm } from '../../shared/util.js';

export default {
  id: 'clock',
  title: '',
  min: { w: 6, h: 5 },
  render(body, { now, today }) {
    body.append(el('div', { class: 'time' }, toHm(now)), el('div', { class: 'date' }, dateLabel(today)));
  },
};
