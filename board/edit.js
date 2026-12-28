import { el } from '../shared/util.js';
import { COLUMNS, FRAMES, ROWS, insert, move, place } from './layout.js';
import { BORDERS } from './settings.js';
import { decorateStack } from './stack.js';
import { WIDGETS } from './widgets/index.js';

const nameOf = (widget) => widget.name ?? widget.title;
export const minOf = (id) => WIDGETS.find((widget) => widget.id === id)?.min;

// 화면 편집. 위젯 위에 투명한 덮개를 씌워 끌기와 크기 조절을 받고, 결과 배치는 board.js에 넘긴다.
// 폰과 세로 화면의 옮기기와 크기 조절은 stack.js가 맡는다.
// host: { grid, panel, isNarrow, getLayout, setLayout, getSettings, change(patch), resetLayout, addPhotos, removePhoto, photoCount, done }
export function createEditor(host) {
  let message = '';

  const say = (text) => { message = text; drawPanel(); };
  function commit(next, failure) {
    message = next ? '' : failure;
    if (next) host.setLayout(next);
    decorate();
  }

  function startDrag(event, item, resize) {
    event.preventDefault();
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    const frame = host.grid.getBoundingClientRect();
    const gap = parseFloat(getComputedStyle(host.grid).columnGap);
    const stepX = (frame.width + gap) / COLUMNS;
    const stepY = (frame.height + gap) / ROWS;
    const ghost = el('div', { class: 'ghost' });
    host.grid.append(ghost);
    let next = null;
    let moved = false;

    const onMove = (e) => {
      const dx = Math.round((e.clientX - event.clientX) / stepX);
      const dy = Math.round((e.clientY - event.clientY) / stepY);
      moved ||= dx !== 0 || dy !== 0;
      const layout = host.getLayout();
      const pointer = { x: Math.floor((e.clientX - frame.left) / stepX), y: Math.floor((e.clientY - frame.top) / stepY) };
      const box = resize
        ? { ...item, w: Math.min(item.w + dx, COLUMNS - item.x), h: Math.min(item.h + dy, ROWS - item.y) }
        : { ...item, x: item.x + dx, y: item.y + dy };
      next = resize ? place(layout, item.id, box, minOf) : move(layout, item.id, box, pointer, minOf);
      const shown = next?.find((other) => other.id === item.id) ?? item;
      ghost.style.gridArea = `${shown.y + 1} / ${shown.x + 1} / span ${shown.h} / span ${shown.w}`;
      ghost.classList.toggle('bad', !next);
    };
    const stop = (e) => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', stop);
      target.removeEventListener('pointercancel', stop);
      ghost.remove();
      if (e.type === 'pointerup' && moved) commit(next, '자리가 모자랍니다. 옆 위젯을 빼거나 줄여 주세요.');
    };
    onMove(event);
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', stop);
    target.addEventListener('pointercancel', stop);
  }

  // 위젯을 그린 뒤 덮개와 손잡이를 붙인다.
  function decorate() {
    const layout = host.getLayout();
    if (host.isNarrow()) {
      decorateStack({ grid: host.grid, layout, nameOf: (id) => nameOf(WIDGETS.find((widget) => widget.id === id)), commit });
      drawPanel();
      return;
    }
    for (const item of layout) {
      const widget = WIDGETS.find(({ id }) => id === item.id);
      const section = host.grid.querySelector(`.widget.${item.id}`);
      section.append(
        el('div', { class: 'cover', onpointerdown: (event) => startDrag(event, item, false) }, el('span', { class: 'tag' }, nameOf(widget))),
        layout.length > 1 ? el('button', { type: 'button', class: 'remove', 'aria-label': `${nameOf(widget)} 빼기`, onclick: () => commit(layout.filter(({ id }) => id !== item.id)) }, '빼기') : '',
        el('div', { class: 'handle', 'aria-hidden': 'true', onpointerdown: (event) => startDrag(event, item, true) }),
      );
    }
    drawPanel();
  }

  const choice = (label, pressed, onclick) => el('button', { type: 'button', 'aria-pressed': String(pressed), onclick }, label);
  const group = (label, ...nodes) => el('div', { class: 'group' }, el('span', { class: 'label' }, label), nodes);

  function drawPanel() {
    const settings = host.getSettings();
    const layout = host.getLayout();
    const spare = WIDGETS.filter((widget) => !layout.some((item) => item.id === widget.id));
    const add = (widget) => {
      if (!host.isNarrow()) { addToGrid(widget); return; }
      commit([{ id: widget.id }, ...layout]);
      host.grid.firstElementChild.scrollIntoView({ block: 'center' });
      say(`${nameOf(widget)} 위젯을 맨 위에 넣었습니다.`);
    };
    const addToGrid = (widget) => commit(insert(layout, widget.id, minOf), `${nameOf(widget)} 넣을 자리가 없습니다. 다른 위젯을 빼거나 줄여 주세요.`);
    host.panel.replaceChildren(
      group('틀', FRAMES.map((frame) => choice(frame.title, frame.id === settings.frame, () => { message = ''; host.change({ frame: frame.id }); decorate(); }))),
      group('테두리', BORDERS.map(([id, label]) => choice(label, id === settings.border, () => { host.change({ border: id }); decorate(); }))),
      group('자동 전환', choice('10분마다', settings.auto, () => { host.change({ auto: !settings.auto }); decorate(); })),
      group('타이머 소리', choice('켜기', settings.sound, () => { host.change({ sound: !settings.sound }); decorate(); })),
      group('가족 사진',
        el('button', { type: 'button', onclick: host.addPhotos }, '더하기'),
        host.photoCount() ? el('button', { type: 'button', onclick: host.removePhoto }, '지금 사진 지우기') : null,
        el('span', { class: 'label' }, `${host.photoCount()}장`)),
      group('넣기', spare.length ? spare.map((widget) => el('button', { type: 'button', onclick: () => add(widget) }, nameOf(widget))) : el('span', { class: 'label' }, '모두 나와 있습니다')),
      el('div', { class: 'group end' },
        el('span', { class: 'label', role: 'status' }, message || (host.isNarrow() ? '‘옮기기’를 끌어 순서를, 오른쪽 아래 모서리를 끌어 크기를 바꿉니다.' : '끌어서 옮기고, 오른쪽 아래 모서리로 크기를 바꿉니다.')),
        el('button', { type: 'button', onclick: () => { message = ''; host.resetLayout(); decorate(); } }, '처음 배치로'),
        el('button', { type: 'button', class: 'primary', onclick: host.done }, '완료')),
    );
  }

  return { decorate, say };
}
