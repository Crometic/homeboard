import { el } from '../../shared/util.js';
import { MUSIC } from '../content/music.js';
import { keepDaily, nextDaily, pickDaily, prevDaily } from '../daily.js';
import { openStory } from '../dialog.js';
import * as spotify from '../spotify.js';

// 화면을 새로 그려도 음악이 끊기지 않도록 재생기는 화면 밖에 하나만 둔다.
const audio = new Audio();
audio.preload = 'none';
let piece = null;
let failed = false;
let button = null;
let message = null;
const SETTLE_MS = 3000;
let settling = 0; // 새 곡을 부탁한 뒤 이때까지는 앞 곡의 소식이 와도 따라가지 않는다.
let screen = null; // 마지막으로 그린 때의 { today, redraw }

const playable = (work) => Boolean(work.audio) || spotify.ready();
const sounding = () => !audio.paused || spotify.playingHere('classic');

function show() {
  if (!button || !playable(piece)) return; // 연결하지 않았으면 스포티파이로만 듣는 곡에는 재생 단추가 없다.
  const playing = sounding();
  button.textContent = playing ? '멈추기' : '듣기';
  button.setAttribute('aria-label', `${piece.title} ${button.textContent}`);
  const free = !audio.paused || !spotify.ready();
  message.textContent = failed ? spotify.trouble()?.message ?? '재생하지 못했습니다. 다시 눌러 주세요.'
    : free && piece.audio ? `연주 ${piece.performer}, ${piece.license}` : `연주 ${piece.player}`;
}

for (const type of ['play', 'pause', 'ended']) audio.addEventListener(type, show);
audio.addEventListener('error', () => { failed = true; show(); });

// 곡이 끝까지 나오면 보드에서 들을 수 있는 다음 곡을 잇는다. 스포티파이로만 듣는 곡은 건너뛴다.
// 손으로 멈추면 'ended'가 생기지 않으므로 저절로 다시 나오지 않는다.
audio.addEventListener('ended', () => {
  do piece = nextDaily('music', MUSIC, screen.today, piece); while (!piece.audio);
  failed = false;
  play();
  screen.redraw();
});

// 스포티파이가 저절로 다음 곡으로 넘어가면 위젯도 따라간다. 두 소리가 겹치지 않게 다른 쪽은 멈춘다.
function follow() {
  if (spotify.playingHere()) audio.pause();
  if (!screen || !spotify.heldHere('classic')) return;
  const { ids } = spotify.current();
  if (ids.includes(piece?.track)) { settling = 0; return; }
  if (Date.now() < settling) return;
  const work = MUSIC.find(({ track }) => ids.includes(track));
  if (work) piece = keepDaily('music', MUSIC, screen.today, work);
  else spotify.letGo(); // 폰에서 다른 음악을 이 보드로 틀었다.
}
spotify.watch(follow);

export const isPlaying = () => sounding() || spotify.playingHere();

function toggle() {
  failed = false;
  if (!sounding()) play();
  else pause();
}

// 연결한 기기에서는 스포티파이로 틀고 뒤 곡들도 이어 준다. 안 되면 무료 녹음이 있는 곡만 그것으로 튼다.
async function play() {
  if (!spotify.ready()) { playFree(); return; }
  const work = piece;
  audio.pause();
  if (spotify.heldHere('classic') && spotify.current().ids.includes(work.track)) { await spotify.toggle(); return; }
  const from = MUSIC.indexOf(work);
  const uris = [...MUSIC.slice(from), ...MUSIC.slice(0, from)].map(({ track }) => `spotify:track:${track}`);
  settling = Date.now() + SETTLE_MS;
  const done = await spotify.play('classic', { uris });
  if (piece !== work) return;
  if (done) { setTimeout(() => { follow(); screen.redraw(); }, SETTLE_MS); return; } // 내려간 곡이면 스포티파이가 다음 곡을 틀었을 수 있다.
  settling = 0;
  failed = true;
  if (work.audio) playFree();
  else show();
}

function playFree() {
  if (!piece.audio) { failed = true; show(); return; }
  spotify.pauseHere();
  if (audio.src !== piece.audio || audio.error) audio.src = piece.audio;
  // 잠금 화면의 재생기에 페이지 이름 대신 곡 이름이 나오게 한다.
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: piece.title, artist: piece.composer, album: piece.original });
  audio.play().then(() => { failed = false; show(); }, (error) => {
    if (error.name === 'AbortError') return; // 불러오는 중에 멈추거나 다음 곡으로 넘긴 것은 고장이 아니다.
    failed = true;
    show();
  });
}

// 듣는 중이면 넘긴 곡을 이어서 튼다. 넘긴 곡이 스포티파이로만 듣는 곡이면 멈춘다.
function skip(move, today, redraw) {
  const playing = sounding();
  failed = false;
  piece = move('music', MUSIC, today, piece);
  if (playing && playable(piece)) play();
  else pause();
  redraw();
}

// 로그인이나 키 없이 그 곡의 화면을 연다. 스포티파이 앱이 있으면 앱이, 없으면 웹이 열린다.
const trackUrl = ({ track }) => `https://open.spotify.com/track/${track}`;
// 스포티파이에서 그 트랙이 내려갔을 때를 위해 검색도 열 수 있게 한다.
const searchUrl = ({ search }) => `https://open.spotify.com/search/${encodeURIComponent(search)}`;
function pause() {
  audio.pause();
  if (spotify.playingHere('classic')) spotify.pauseHere();
}

const openPiece = (work) => openStory({
  label: '곡 설명',
  title: work.title,
  lines: [work.original, `${work.composer}, ${work.kind}`, `스포티파이 연주: ${work.player}`],
  text: work.about,
  link: { href: trackUrl(work), label: '스포티파이로 듣기', onclick: pause },
  more: { href: searchUrl(work), label: '스포티파이에서 다른 연주 찾기' },
});

export default {
  id: 'music',
  title: '오늘의 클래식',
  min: { w: 7, h: 4 },
  render(body, { today, redraw }) {
    if (!sounding()) piece = pickDaily('music', MUSIC, today); // 듣는 중에는 자정이 지나도 곡을 바꾸지 않는다.
    screen = { today, redraw };
    const work = piece;
    button = playable(work) ? el('button', { type: 'button', class: 'soft', onclick: toggle }) : null;
    message = el('p', { class: 'credit sub oneline' }, `스포티파이로 듣는 곡, ${work.kind}`);
    body.append(
      el('div', { class: 'piece' },
        el('button', { type: 'button', class: 'about', 'aria-haspopup': 'dialog', 'aria-label': `${work.title} 설명 보기`, onclick: () => openPiece(work) },
          el('span', { class: `dish oneline${work.title.length > 13 ? ' long' : ''}` }, work.title), el('span', { class: 'original sub oneline' }, work.original), el('span', { class: 'sub oneline' }, work.composer)),
        button),
      message,
      el('a', { class: 'next spotify', href: trackUrl(work), target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${work.title} 스포티파이로 듣기`, onclick: pause }, '스포티파이'),
      el('button', { type: 'button', class: 'prev', onclick: () => skip(prevDaily, today, redraw) }, '이전 곡'),
      el('button', { type: 'button', class: 'next', onclick: () => skip(nextDaily, today, redraw) }, '다음 곡'),
    );
    show();
  },
};
