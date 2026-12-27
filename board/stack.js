import { el } from '../shared/util.js';

// 폰과 세로 화면의 배치: 위에서 아래로 늘어선 [{ id, h?, wide? }]. h는 높이(px), wide는 두 칸 화면에서 가로를 다 쓸지.
// 비어 있는 값은 내용에 맞춘 원래 크기다. 아이패드 가로 배치(layout.js)와 따로 보관한다.
const STEP = 10;
const LOW = 110; // 편집 단추 두 줄이 들어가는 높이
const HIGH = 1200;
const SIDE = 80; // 옆으로 이만큼 끌면 한 칸과 두 칸을 바꾼다.

// 저장한 순서가 없거나 망가졌으면 fallback(가로 배치의 위젯들)을 쓴다. 모르는 위젯과 이상한 값만 골라 버린다.
export function readStack(saved, ids, fallback) {
  const seen = new Set();
  const stack = (Array.isArray(saved) ? saved : [])
    .filter((item) => item && ids.includes(item.id) && !seen.has(item.id) && seen.add(item.id))
    .map(({ id, h, wide }) => ({ id, ...(Number.isFinite(h) && { h: Math.min(Math.max(h, LOW), HIGH) }), ...(typeof wide === 'boolean' && { wide }) }));
  return stack.length ? stack : ids.filter((id) => fallback.some((item) => item.id === id)).map((id) => ({ id }));
}

export function dressSection(section, { h, wide }) {
  if (h) { section.classList.add('sized'); section.style.height = `${h}px`; }
  if (wide !== undefined) section.classList.add(wide ? 'wide' : 'half');
}

// 고른 높이가 내용보다 작으면 잘리지 않을 만큼 늘린다. 목록은 이미 "외 N개"로 접힌 뒤다.
export function growToFit(section) {
  const parts = [section, ...section.querySelectorAll('.body, .rows, .notes')];
  for (let turn = 0; turn < 4; turn += 1) {
    const over = Math.max(...parts.map((part) => part.scrollHeight - part.clientHeight));
    if (over <= 1) return;
    section.style.height = `${section.offsetHeight + over}px`;
  }
}

const shift = (layout, from, to) => {
  const next = [...layout];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
};

// 손가락을 떼거나 끊길 때까지 따라간다. 화면 위아래 끝에 대고 있으면 천천히 넘긴다.
function follow(event, onMove, onEnd) {
  event.preventDefault();
  const target = event.currentTarget;
  target.setPointerCapture(event.pointerId);
  let point = event;
  let moved = false;
  let frame = 0;
  const bottom = document.querySelector('#panel .end').getBoundingClientRect().top - 20; // 아래 고정 막대 바로 위
  const scroll = () => {
    const speed = point.clientY < 70 ? -9 : point.clientY > bottom ? 9 : 0;
    if (moved && speed) { window.scrollBy(0, speed); onMove(point); }
    frame = requestAnimationFrame(scroll);
  };
  const move = (e) => {
    if (e.pointerId !== event.pointerId) return;
    point = e;
    moved ||= Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) > 6;
    if (moved) onMove(e);
  };
  const stop = (e) => {
    if (e.pointerId !== event.pointerId) return;
    cancelAnimationFrame(frame);
    for (const [type, run] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]]) target.removeEventListener(type, run);
    onEnd(e.type === 'pointerup' && moved);
  };
  for (const [type, run] of [['pointermove', move], ['pointerup', stop], ['pointercancel', stop]]) target.addEventListener(type, run);
  frame = requestAnimationFrame(scroll);
}

// 위젯마다 옮기기, 위로, 아래로, 빼기, 크기 손잡이를 얹는다. 덮개 자체는 손가락으로 화면을 넘길 수 있게 둔다.
export function decorateStack({ grid, layout, nameOf, commit }) {
  const section = (id) => grid.querySelector(`.widget.${id}`);

  // 바꾼 뒤에도 그 위젯이 손가락 아래 같은 높이에 있게 한다.
  function apply(id, next) {
    const before = section(id).getBoundingClientRect().top;
    commit(next);
    window.scrollBy(0, section(id).getBoundingClientRect().top - before);
  }

  function drag(event, item) {
    const node = section(item.id);
    let order = layout;
    let last = null;
    node.classList.add('dragging');
    follow(event, (point) => {
      const over = layout.find(({ id }) => {
        const box = section(id).getBoundingClientRect();
        return id !== item.id && point.clientX >= box.left && point.clientX <= box.right && point.clientY >= box.top && point.clientY <= box.bottom;
      })?.id ?? null;
      if (over === last) return; // 자리를 바꾼 위젯 위에 그대로 있으면 되돌아가지 않는다.
      last = over;
      if (!over) return;
      const place = (id) => order.findIndex((other) => other.id === id);
      order = shift(order, place(item.id), place(over));
      order.forEach(({ id }, index) => { section(id).style.order = index; });
    }, (done) => apply(item.id, done ? order : layout));
  }

  function resize(event, item) {
    const node = section(item.id);
    const height = node.offsetHeight;
    const start = event.clientY + window.scrollY;
    const isWide = node.offsetWidth > grid.clientWidth * 0.6;
    const columns = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    let next = item;
    node.classList.add('dragging');
    follow(event, (point) => {
      const dy = Math.round((point.clientY + window.scrollY - start) / STEP) * STEP;
      const dx = point.clientX - event.clientX;
      const h = Math.min(Math.max(height + dy, LOW), HIGH);
      const wide = columns > 1 && Math.abs(dx) > SIDE && (dx > 0) !== isWide ? dx > 0 : item.wide;
      next = { ...item, ...(dy && { h }), ...(wide !== undefined && { wide }) };
      if (dy) { node.classList.add('sized'); node.style.height = `${h}px`; }
      node.classList.toggle('wide', wide === true);
      node.classList.toggle('half', wide === false);
    }, (done) => apply(item.id, done ? layout.map((other) => (other === item ? next : other)) : layout));
  }

  layout.forEach((item, index) => {
    const name = nameOf(item.id);
    const changed = Boolean(item.h) || item.wide !== undefined;
    const button = (label, onclick, enabled = true) => el('button', { type: 'button', disabled: !enabled, 'aria-label': `${name} ${label}`, onclick }, label);
    section(item.id).append(el('div', { class: 'cover stack' },
      el('div', { class: 'bar' },
        button('위로', () => apply(item.id, shift(layout, index, index - 1)), index > 0),
        button('아래로', () => apply(item.id, shift(layout, index, index + 1)), index < layout.length - 1),
        layout.length > 1 ? button('빼기', () => commit(layout.filter((other) => other !== item))) : null),
      el('div', { class: 'bar' },
        el('span', { class: 'grip', onpointerdown: (event) => drag(event, item) }, changed ? '옮기기' : `${name} 옮기기`),
        changed ? button('원래 크기', () => apply(item.id, layout.map((other) => (other === item ? { id: item.id } : other)))) : null)),
    el('div', { class: 'handle', 'aria-hidden': 'true', onpointerdown: (event) => resize(event, item) }));
  });
}
