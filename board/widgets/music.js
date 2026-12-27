import { el } from '../../shared/util.js';
import { MUSIC } from '../content/music.js';
import { nextDaily, pickDaily } from '../daily.js';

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
  if (audio.paused) play();
  else audio.pause();
}

function play() {
  if (audio.src !== piece.audio || audio.error) audio.src = piece.audio;
  // 잠금 화면의 재생기에 페이지 이름 대신 곡 이름이 나오게 한다.
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: piece.title, artist: piece.composer, album: piece.original });
  audio.play().catch((error) => {
    if (error.name === 'AbortError') return; // 불러오는 중에 멈추거나 다음 곡으로 넘긴 것은 고장이 아니다.
    failed = true;
    show();
  });
}

// 듣는 중이면 다음 곡을 이어서 틀고, 멈춰 있으면 곡만 바꾼다.
function skip(today, redraw) {
  const playing = !audio.paused;
  failed = false;
  piece = nextDaily('music', MUSIC, today, piece);
  if (playing) play();
  redraw();
}

// 로그인이나 키 없이 검색 화면만 연다. 스포티파이 앱이 있으면 앱이, 없으면 웹이 열린다.
const spotifyUrl = ({ search }) => `https://open.spotify.com/search/${encodeURIComponent(search)}`;

export default {
  id: 'music',
  title: '오늘의 클래식',
  min: { w: 7, h: 4 },
  render(body, { today, redraw }) {
    if (audio.paused) piece = pickDaily('music', MUSIC, today); // 듣는 중에는 자정이 지나도 곡을 바꾸지 않는다.
    button = el('button', { type: 'button', class: 'soft', onclick: toggle });
    message = el('p', { class: 'credit sub oneline' });
    body.append(
      el('div', { class: 'piece' }, el('div', {}, el('p', { class: 'dish oneline' }, piece.title), el('p', { class: 'original sub oneline' }, piece.original), el('p', { class: 'sub oneline' }, piece.composer)), button),
      message,
      el('a', { class: 'next spotify', href: spotifyUrl(piece), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${piece.title} 스포티파이에서 찾기`, onclick: () => audio.pause() }, '스포티파이'),
      el('button', { type: 'button', class: 'next', onclick: () => skip(today, redraw) }, '다음 곡'),
    );
    show();
  },
};
