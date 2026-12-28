import { listNodes } from '../shared/editor.js';
import { icon } from '../shared/icons.js';
import { DEFAULT_STEPS, EVENT_WORDS, MAX_STEPS, SLOTS, hasOwnSteps, kidEvents, kidRows, packPatch, stepsOf } from '../shared/kids.js';
import { el, newId } from '../shared/util.js';

const section = (name, title, ...nodes) => el('section', { class: name }, el('h3', {}, title), ...nodes);
const note = (text) => el('p', { class: 'sub' }, text);
const button = (label, onclick) => el('button', { type: 'button', class: 'wide', onclick }, label);

// 아이들 탭의 목록. open(list, item|null)은 고치기나 추가 창을 연다.
export function kidsNodes({ data, today, api, act, open }) {
  const rows = (list, items) => listNodes(list, items, {
    today,
    onOpen: (item) => open(list, item),
    onCheck: (item, packed) => act(() => api.update('kids', item.id, packPatch(packed, today))),
  });
  const supplies = kidRows(data, 'supply');

  const events = kidEvents(data);
  const eventSection = section('kid-events', '아이들 일정',
    ...(data.events ? rows('events', events) : [el('p', { class: 'hot' }, '일정을 불러오지 못했습니다.')]),
    note(`${events.length || !data.events ? '' : '다가오는 7일 동안 없습니다. '}제목에 ${Object.values(EVENT_WORDS).flat().join(', ')} 또는 아래에 넣은 말이 있는 일정입니다.`),
    button('일정 추가', () => open('events', null)));
  if (!supplies) return [note('준비물과 순서는 서버를 새 버전으로 배포하면 쓸 수 있습니다.'), eventSection];

  // 차례를 1부터 다시 매기고, 달라진 줄만 저장한다.
  const moveUp = (steps, index) => act(async () => {
    const order = [...steps];
    [order[index - 1], order[index]] = [order[index], order[index - 1]];
    for (const [at, step] of order.entries()) {
      if (step.sort !== String(at + 1)) await api.update('kids', step.id, { sort: String(at + 1) });
    }
  });
  const stepRow = (step, index, steps) => el('li', { class: 'item' },
    icon(step.icon),
    el('button', { class: 'open', type: 'button', 'aria-haspopup': 'dialog', onclick: () => open('step', step) },
      el('span', { class: 'label' }, step.title), step.minutes ? el('span', { class: 'right sub' }, `${step.minutes}분`) : null),
    index ? el('button', { class: 'up', type: 'button', 'aria-label': `${step.title} 위로`, onclick: (event) => { event.target.disabled = true; moveUp(steps, index); } }, '위로') : null);
  const slotNodes = (slot) => {
    const steps = stepsOf(data, slot);
    return [
      el('h4', {}, slot),
      steps.length ? el('ul', {}, steps.map(stepRow)) : note('아직 없습니다.'),
      steps.length > MAX_STEPS ? note(`보드에는 앞의 ${MAX_STEPS}개까지 보입니다.`) : '',
    ];
  };
  // 같은 id로 다시 보내므로 중간에 끊겨 다시 눌러도 두 번 들어가지 않는다.
  const ids = DEFAULT_STEPS.map(newId);
  const saveDefaults = () => act(async () => {
    for (const [index, step] of DEFAULT_STEPS.entries()) await api.add('kids', { id: ids[index], ...step });
  });
  const stepSection = section('kid-steps', '오늘 순서',
    ...(hasOwnSteps(data)
      ? [...SLOTS.flatMap(slotNodes), button('순서 추가', () => open('step', null))]
      : [
        ...SLOTS.map((slot) => note(`${slot}: ${stepsOf(data, slot).map((step) => step.title).join(', ')}`)),
        button('이 순서를 바꾸기', (event) => { event.target.disabled = true; saveDefaults(); }),
      ]));

  const words = kidRows(data, 'word');
  return [
    section('kid-supplies', '준비물', ...(supplies.length ? rows('supply', supplies) : [note('아직 없습니다. 위에서 추가하세요.')])),
    eventSection,
    stepSection,
    section('kid-words', '일정 고르는 말', ...(words.length ? rows('word', words) : []), note('아이 이름이나 "동물원" 같은 말을 넣으면 그 말이 든 일정도 보입니다.'), button('말 추가', () => open('word', null))),
  ];
}
