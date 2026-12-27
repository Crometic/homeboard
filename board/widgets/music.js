import { diffDays, el } from '../../shared/util.js';
import { MUSIC } from '../content/music.js';

// 화면을 새로 그려도 음악이 끊기지 않도록 재생기는 화면 밖에 하나만 둔다.
const audio = new Audio();
audio.preload = 'none';
let piece = null;
let failed = false;
let button = null;
let message = null;

function show() {
  if (!button) return;
  const playing = !audio.paused;
  button.textContent = playing ? '멈추기' : '듣기';
  button.setAttribute('aria-label', `${piece.title} ${button.textContent}`);
  message.textContent = failed ? '재생하지 못했습니다. 다시 눌러 주세요.' : `연주 ${piece.performer}, ${piece.license}`;
}

for (const type of ['play', 'pause', 'ended']) audio.addEventListener(type, show);
audio.addEventListener('error', () => { failed = true; show(); });

export const isPlaying = () => !audio.paused;

function toggle() {
  failed = false;
  if (!audio.paused) { audio.pause(); return; }
  if (audio.src !== piece.audio || audio.error) audio.src = piece.audio;
  audio.play().catch(() => { failed = true; show(); });
}

export default {
  id: 'music',
  title: '오늘의 클래식',
  min: { w: 7, h: 4 },
  render(body, { today }) {
    const day = diffDays('2026-01-01', today);
    if (audio.paused) piece = MUSIC[((day % MUSIC.length) + MUSIC.length) % MUSIC.length]; // 듣는 중에는 자정이 지나도 곡을 바꾸지 않는다.
    button = el('button', { type: 'button', class: 'soft', onclick: toggle });
    message = el('p', { class: 'credit sub oneline' });
    body.append(
      el('div', { class: 'piece' }, el('div', {}, el('p', { class: 'dish oneline' }, piece.title), el('p', { class: 'sub oneline' }, piece.composer)), button),
      message,
    );
    show();
  },
};
