import { kidEvents } from '../../shared/kids.js';
import { hold } from '../hold.js';
import { renderEvents } from './events.js';

export default {
  id: 'kid-events',
  title: '아이들 일정',
  list: 'events',
  hold: true,
  min: { w: 7, h: 5 },
  render(body, ctx) {
    renderEvents(body, ctx, kidEvents(ctx.data), (node, event) => hold(node, () => ctx.editItem('events', event)));
  },
};
