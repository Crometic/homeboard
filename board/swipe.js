import { dropClick } from './hold.js';

// 손가락을 따라 옆 화면(틀)으로 넘긴다. 위아래로 움직이면 원래 하던 스크롤에 맡긴다.
const LOCK = 10; // 이만큼 옆으로 움직이면 넘기기로 본다.
const PULL = 0.25; // 더 넘길 화면이 없는 끝에서는 조금만 따라온다.
const FAR = 0.3; // 화면 너비의 이만큼 끌었거나
const FLICK = 0.25; // 이 빠르기(px/ms)로 튕기면 넘어간다.
const RECENT_MS = 100;
const EASE = 'cubic-bezier(.22, .8, .3, 1)';

// canStart(target): 지금 여기서 시작해도 되는지, pageAt(step): 옆 화면을 grid 안에 그려 돌려준다(없으면 null),
// done(step): 넘기기가 끝난 뒤. 0이면 제자리로 돌아온 것이다.
export function createSwipe({ grid, canStart, pageAt, done }) {
  let drag = null; // 손가락이 닿아 있는 동안
  let slide = null; // 손을 뗀 뒤 미끄러지는 동안
  let locked = false;
  let page = null;
  let side = 0;

  const show = (x) => { grid.style.transform = `translate3d(${x}px, 0, 0)`; };

  function turnTo(step) {
    if (step === side) return;
    page?.remove();
    side = step;
    page = step ? pageAt(step) : null;
    if (!page) return;
    page.setAttribute('aria-hidden', 'true');
    page.style.left = `${step * innerWidth}px`;
  }

  function lock(event) {
    locked = true;
    drag.x = event.clientX; // 여기서부터 따라가야 처음에 튀지 않는다.
    grid.setPointerCapture(event.pointerId); // 처음 누른 단추는 pointerleave를 받아 길게 누르기를 그만둔다.
    document.body.classList.add('swiping');
  }

  function finish(step) {
    slide?.cancel();
    slide = null;
    locked = false;
    page?.remove();
    page = null;
    side = 0;
    grid.style.transform = '';
    document.body.classList.remove('swiping');
    done(step);
  }

  function release(cancelled) {
    const { dx, points } = drag;
    drag = null;
    if (!locked) return;
    if (!cancelled) dropClick();
    const [first, last] = [points[0], points.at(-1)];
    const speed = (last.x - first.x) / Math.max(last.t - first.t, 1);
    const toward = -side * speed; // 넘기는 쪽이면 양수
    const go = !cancelled && page && toward > -FLICK && (toward > FLICK || Math.abs(dx) > innerWidth * FAR);
    const from = page ? dx : dx * PULL;
    const to = go ? -side * innerWidth : 0;
    const step = go ? side : 0;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = still ? 0 : Math.min(Math.max(Math.abs(to - from) / Math.max(Math.abs(speed), 1.5), 180), 340);
    slide = grid.animate([{ transform: `translate3d(${from}px, 0, 0)` }, { transform: `translate3d(${to}px, 0, 0)` }], { duration, easing: EASE, fill: 'forwards' });
    slide.step = step;
    slide.onfinish = () => finish(step);
  }

  // 내용이 짧은 화면의 빈 곳과 아래 탭 줄에서도 넘길 수 있게 화면 전체에서 듣는다.
  document.body.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    // 두 번째 손가락이 닿으면 그만둔다. 손을 뗀 것을 놓쳤을 때도 앞의 것을 정리하고 새로 시작한다.
    if (drag) release(true);
    if (!event.isPrimary) return;
    if (slide) { // 미끄러지는 중에 또 넘기면 앞의 것을 바로 끝내고 잇는다.
      const { step } = slide;
      grid.setPointerCapture(event.pointerId);
      finish(step);
      dropClick();
    } else if (!canStart(event.target)) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, points: [] };
  });
  document.body.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    if (!locked) {
      const across = Math.abs(event.clientX - drag.x);
      const along = Math.abs(event.clientY - drag.y);
      if (Math.max(across, along) < LOCK) return;
      if (along >= across || !canStart(null)) { drag = null; return; }
      lock(event);
    }
    drag.dx = event.clientX - drag.x;
    drag.points = [...drag.points.filter(({ t }) => event.timeStamp - t < RECENT_MS), { x: event.clientX, t: event.timeStamp }];
    if (drag.dx) turnTo(drag.dx < 0 ? 1 : -1);
    show(page ? drag.dx : drag.dx * PULL);
  });
  for (const type of ['pointerup', 'pointercancel']) {
    document.body.addEventListener(type, (event) => {
      if (event.pointerId !== drag?.id) return;
      // 떼기 전에 멈춰 있었으면 튕긴 것이 아니다.
      if (locked) drag.points = [...drag.points.filter(({ t }) => event.timeStamp - t < RECENT_MS), { x: drag.x + drag.dx, t: event.timeStamp }];
      release(type === 'pointercancel');
    });
  }

  return { get busy() { return locked; } };
}
