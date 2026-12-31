import { MUSIC } from '../board/content/music.js';
import { accessToken, daysLeft, disconnect, finishLogin, isConnected, login, savedClientId } from '../shared/spotify-auth.js';
import { el } from '../shared/util.js';

// 실제 아이패드에서 로그인과 소리가 되는지 보는 시험 페이지. 결과에는 비밀 값을 적지 않는다.
const $ = (id) => document.getElementById(id);
const say = (text) => { $('message').textContent = text; };
const showStep = () => {
  const connected = isConnected();
  $('before').hidden = connected;
  $('after').hidden = !connected;
  $('leave').hidden = !connected;
  $('client').value = savedClientId();
  note('로그인', connected ? `됨 (${daysLeft()}일 남음)` : '안 됨');
};
const fail = (error) => { say(error.message); if (error.code === 'LOGIN') showStep(); };
const results = new Map();
const note = (name, value) => {
  results.set(name, value);
  $('report').replaceChildren(...[...results].flatMap(([key, text]) => [el('dt', {}, key), el('dd', {}, text)]));
};

const standalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
note('여는 방식', standalone ? '홈 화면 앱' : '브라우저');

async function call(method, path, body) {
  const send = async (renew) => fetch(`https://api.spotify.com/v1${path}`, { method, headers: { Authorization: `Bearer ${await accessToken({ renew })}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  let response = await send(false);
  if (response.status === 401) response = await send(true);
  const text = await response.text();
  let reply = null;
  try { reply = JSON.parse(text); } catch { /* 성공하면 내용이 없을 때가 많다. */ }
  if (!response.ok) throw new Error(`${response.status} ${reply?.error?.message ?? ''}`.trim());
  return reply;
}

let player;
let device;
let latest = null;

function start() {
  note('재생 도구', '불러오는 중');
  window.onSpotifyWebPlaybackSDKReady = () => {
    player = new window.Spotify.Player({ name: '우리집 보드', getOAuthToken: (give) => { accessToken().then(give, fail); } });
    player.addListener('ready', ({ device_id: id }) => { device = id; note('재생 도구', '준비됨'); say('"소리 시험"을 눌러 주세요.'); $('play').disabled = false; });
    player.addListener('not_ready', () => note('재생 도구', '연결이 끊김'));
    for (const [type, name] of [['initialization_error', '이 브라우저에서 재생 불가'], ['authentication_error', '로그인 또는 권한 문제'], ['account_error', '프리미엄 확인 실패'], ['playback_error', '재생 오류']]) {
      player.addListener(type, ({ message }) => { note(type === 'playback_error' ? '재생 오류' : '재생 도구', `${name}: ${message}`); });
    }
    player.addListener('autoplay_failed', () => note('자동 재생', '막힘: 소리 시험을 한 번 더 눌러 주세요'));
    player.addListener('player_state_changed', (state) => {
      if (!state) return;
      const { name } = state.track_window.current_track;
      if (latest && latest.name !== name) note('다음 곡으로 이어짐', '됨');
      latest = { name };
      note('지금 곡', `${name}${state.paused ? ' (멈춤)' : ''}`);
      $('pause').textContent = state.paused ? '이어 듣기' : '멈추기';
      for (const id of ['next', 'ending', 'pause']) $(id).disabled = false;
    });
    player.connect().then((ok) => { if (!ok) note('재생 도구', '연결 실패'); });
  };
  document.head.append(el('script', { src: 'https://sdk.scdn.co/spotify-player.js', onerror: () => note('재생 도구', '받지 못함') }));
  // 소리가 정말 흐르는지는 재생 위치가 늘어나는 것으로 본다.
  let before = 0;
  setInterval(async () => {
    const state = await player?.getCurrentState();
    if (!state || state.paused) return;
    if (state.position > before) note('재생 위치', `${Math.floor(state.position / 1000)}초`);
    before = state.position;
  }, 1000);
  call('GET', '/me/playlists?limit=1').then(({ total }) => note('내 재생목록', `${total}개 읽음`), (error) => { note('내 재생목록', `실패: ${error.message}`); if (error.code) fail(error); });
}

const press = (id, run) => { $(id).onclick = async () => { try { await run(); } catch (error) { if (error.code) fail(error); else say(`되지 않았습니다. ${error.message}`); } }; };
press('play', async () => {
  const awake = player.activateElement(); // 아이패드는 손으로 누른 순간에만 소리를 허락한다.
  await awake;
  await call('PUT', `/me/player/play?device_id=${encodeURIComponent(device)}`, { uris: MUSIC.slice(0, 3).map(({ track }) => `spotify:track:${track}`) });
  say('소리가 나나요? "다음 곡"과 "곡 끝으로"도 눌러 보세요.');
});
press('next', () => player.nextTrack());
press('pause', () => player.togglePlay());
press('ending', async () => {
  const state = await player.getCurrentState();
  if (state) await player.seek(Math.max(state.duration - 6000, 0));
  say('6초 뒤 저절로 다음 곡이 나오는지 보세요.');
});
$('login').onsubmit = async (event) => {
  event.preventDefault();
  try { await login($('client').value); } catch (error) { say(error.message); }
};
$('leave').onclick = () => { player?.disconnect(); disconnect(); location.reload(); };

try {
  if (await finishLogin()) say('로그인했습니다. 재생 도구를 준비하고 있습니다.');
} catch (error) {
  say(error.message);
}
showStep();
if (isConnected()) start();
