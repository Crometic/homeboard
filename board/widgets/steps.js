import { icon } from '../../shared/icons.js';
import { MAX_STEPS, outfit, slotAt, stepsOf } from '../../shared/kids.js';
import { el } from '../../shared/util.js';

export default {
  id: 'steps',
  title: '',
  name: '오늘 순서',
  min: { w: 8, h: 9 },
  render(body, { data, weather, now, today, play, startTimer, redraw }) {
    const { slot, active } = slotAt(now);
    const steps = stepsOf(data, slot).slice(0, MAX_STEPS);
    const isDone = (step) => active && play.isDone(step.id, today);
    const next = active ? steps.find((step) => !isDone(step)) : null;
    const clothes = outfit(weather, today);
    const heading = !active ? `다음은 ${slot} 순서` : next || !steps.length ? `${slot} 순서` : '다 했어요';

    const card = (step) => {
      const done = isDone(step);
      const wear = step.icon === 'clothes' && !done ? clothes : [];
      return el('li', { class: `step${done ? ' done' : step === next ? ' now' : ''}` },
        el('button', { type: 'button', class: 'big', disabled: !active, 'aria-pressed': String(done), onclick: () => { play.toggleDone(step.id, today); redraw(); } },
          icon(done ? 'check' : step.icon),
          el('span', { class: 'name' }, step.title),
          wear.length ? el('span', { class: 'wear', role: 'img', 'aria-label': wear.map(([, label]) => label).join(', ') }, wear.map(([name]) => icon(name))) : null),
        active && !done && Number(step.minutes) ? el('button', { type: 'button', class: 'soft start', 'aria-label': `${step.title} ${step.minutes}분 시작`, onclick: () => startTimer(Number(step.minutes)) }, `${step.minutes}분`) : null);
    };
    body.append(
      el('h2', {}, heading),
      steps.length ? el('ul', { class: `cards${active ? '' : ' later'}${steps.length > 4 ? ' many' : ''}` }, steps.map(card)) : el('p', { class: 'sub' }, '폰의 아이들 탭에서 순서를 넣어 주세요.'),
    );
  },
};
