import { icon, svg } from '../../shared/icons.js';
import { timerAt } from '../../shared/kids.js';
import { el } from '../../shared/util.js';
import { hold } from '../hold.js';

const CHOICES = [[2, '양치'], [5, '정리'], [10, '출발']];
const RADIUS = 42;
const ROUND = 2 * Math.PI * RADIUS;

const leftText = ({ done, minutes }) => (done ? '다 됐어요' : `${minutes}분 남음`);

export default {
  id: 'timer',
  title: '남은 시간',
  min: { w: 8, h: 6 },
  render(body, { play, clock, startTimer, stopTimer }) {
    const state = timerAt(play.timer, clock().getTime());
    if (!state) {
      body.append(el('div', { class: 'choices' }, CHOICES.map(([minutes, label]) => el('button', { type: 'button', class: 'soft', onclick: () => startTimer(minutes) }, el('strong', {}, `${minutes}분`), label))));
      return;
    }
    const picture = state.done ? icon('check') : svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' },
      svg('circle', { cx: 50, cy: 50, r: RADIUS, class: 'track' }),
      svg('circle', { cx: 50, cy: 50, r: RADIUS, class: 'left', transform: 'rotate(-90 50 50)', 'stroke-dasharray': ROUND, 'stroke-dashoffset': ROUND * (1 - state.part) }));
    body.append(hold(el('button', { type: 'button', class: state.done ? 'dial done' : 'dial' },
      picture,
      el('span', { class: 'text' }, el('strong', {}, leftText(state)), el('span', { class: 'sub' }, state.done ? '길게 누르면 닫기' : '길게 누르면 멈춤'))), stopTimer));
  },
};

// 1초마다 원과 글자만 고친다. 다른 위젯까지 다시 그리지 않는다.
export function paintTimer(state) {
  document.querySelector('.dial .left')?.setAttribute('stroke-dashoffset', ROUND * (1 - state.part));
  const text = document.querySelector('.dial strong');
  if (text && text.textContent !== leftText(state)) text.textContent = leftText(state);
}
