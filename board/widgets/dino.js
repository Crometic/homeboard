import { showDialog } from '../../shared/editor.js';
import { el } from '../../shared/util.js';
import { DINOS } from '../content/dino.js';
import { pickDaily } from '../daily.js';
import { hold } from '../hold.js';

const IDLE_MS = 5 * 60_000;

// 화면은 1분마다 새로 그리지만 그림은 한 번만 받는다.
let shown = null;

function picture(dino) {
  if (shown?.dino === dino && !shown.failed) return shown.node;
  const node = el('img', { alt: '오늘의 공룡' }); // 이름은 눌러야 알려 준다.
  const current = { dino, node, failed: false };
  shown = current;
  node.addEventListener('error', () => {
    current.failed = true; // 다음에 그릴 때 다시 받는다.
    const who = node.parentElement?.querySelector('.who');
    if (who) who.textContent = dino.name; // 그림이 없으면 맞힐 수 없으니 이름을 보여 준다.
    node.remove();
  });
  node.src = dino.image;
  return node;
}

// 부모가 다른 공룡을 고르는 창. 그림은 이때 처음, 보이는 것부터 받는다.
function openAll(choose) {
  const dialog = showDialog({
    label: '공룡 전체 보기',
    name: 'listing dinos',
    idle: IDLE_MS,
    content: el('form', { onsubmit: (event) => event.preventDefault() },
      el('h2', {}, '공룡', el('span', { class: 'sub' }, ` ${DINOS.length}종`)),
      el('div', { class: 'scroll' }, el('ul', {}, DINOS.map((dino) => el('li', {}, el('button', { type: 'button', onclick: () => { dialog.close(); choose(dino); } },
        el('img', { alt: '', loading: 'lazy', src: dino.image }), dino.name))))),
      el('div', { class: 'buttons' }, el('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => dialog.close() }, '닫기'))),
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
}

export default {
  id: 'dino',
  title: '',
  name: '오늘의 공룡',
  min: { w: 6, h: 6 },
  render(body, { today, play, redraw }) {
    const dino = DINOS.find(({ id }) => id === play.dino(today)) ?? pickDaily('dino', DINOS, today);
    const named = play.isNamed(today);
    const card = el('button', { type: 'button', class: 'dino-card', 'aria-pressed': String(named), onclick: () => { play.toggleNamed(today); redraw(); } },
      el('span', { class: named ? 'who named' : 'who' }, named ? dino.name : '누구일까?'));
    card.prepend(picture(dino));
    const choose = ({ id }) => { play.pickDino(id, today); redraw(); }; // 오늘만 바뀐다. 내일은 원래 차례의 공룡이 나온다.
    body.append(
      hold(card, () => openAll(choose), { keyboard: false }),
      el('button', { type: 'button', class: 'dino-next', onclick: () => choose(DINOS[(DINOS.indexOf(dino) + 1) % DINOS.length]) }, '다음 공룡'),
    );
  },
};
