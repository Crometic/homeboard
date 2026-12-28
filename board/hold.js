// 아이가 스쳐도 바뀌지 않게, 1초 동안 눌러야 움직이는 부모용 자리.
const HOLD_MS = 1000;
const SLIP = 12; // 이만큼 움직이면 누른 것으로 보지 않는다.

// 창이 열린 뒤 손을 떼는 것이 새로 누른 것으로 이어지지 않게, 다음에 다시 누를 때까지의 클릭은 버린다.
export function dropClick() {
  const drop = (event) => { if (event.detail === 0) return; event.preventDefault(); event.stopPropagation(); };
  window.addEventListener('click', drop, true);
  window.addEventListener('pointerdown', () => window.removeEventListener('click', drop, true), { capture: true, once: true });
}

// keyboard: false면 키보드로 누르는 것은 이 자리의 다른 클릭 동작에 맡긴다.
export function hold(node, run, { keyboard = true } = {}) {
  let timer;
  let from = null;
  const mine = (event) => event.target.closest('.holdable') === node; // 안쪽에 다른 자리가 있으면 그쪽이 먼저다.
  const cancel = () => { clearTimeout(timer); from = null; node.classList.remove('holding'); };
  node.classList.add('holdable');
  node.addEventListener('pointerdown', (event) => {
    if (!mine(event)) return;
    cancel();
    from = event;
    node.classList.add('holding');
    timer = setTimeout(() => { cancel(); if (!node.isConnected) return; dropClick(); run(); }, HOLD_MS); // 누르는 사이 다시 그려졌으면 없던 일로 한다.
  });
  node.addEventListener('pointermove', (event) => { if (from && Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) > SLIP) cancel(); });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) node.addEventListener(type, cancel);
  node.addEventListener('contextmenu', (event) => event.preventDefault());
  // 키보드와 화면 읽기로 누르면 바로 움직인다.
  if (keyboard) node.addEventListener('click', (event) => { if (event.detail === 0 && mine(event)) run(); });
  return node;
}
