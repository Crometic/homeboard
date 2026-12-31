import { accessToken, callSpotify, isConnected } from '../shared/spotify-auth.js';
import { ApiError, el } from '../shared/util.js';

// 스포티파이 재생기는 화면 밖에 하나만 둔다. 연결한 기기에서만 공식 재생 도구를 받는다.
// 곡 정보는 화면에 보이는 동안만 기억하고 저장하지 않는다.
const SDK_URL = 'https://sdk.scdn.co/spotify-player.js';
const POLL_MS = 10_000;
const LIST_MAX = 200;

let player = null;
let device = null;
let source = null; // 이 보드에서 무엇을 틀었는지: 'classic' | 'mine'
let now = null; // { id, ids, uri, name, artists, image, url, paused, local, where, locked }
let problem = null;
const watchers = new Set();

export const connected = isConnected;
export const watch = (run) => watchers.add(run);
export const current = () => now;
export const trouble = () => problem;
export const ready = () => Boolean(device) && isConnected();
export const playingHere = (kind) => Boolean(now?.local && !now.paused && (!kind || source === kind));
export const heldHere = (kind) => Boolean(now?.local && source === kind);
export const letGo = () => { source = 'mine'; };

function change(next, error = problem) {
  if (JSON.stringify([next, error?.message]) === JSON.stringify([now, problem?.message])) return;
  now = next;
  problem = error;
  for (const run of watchers) run();
}

const LINK = /^spotify:(track|episode):(\w+)$/;
function describe(item, rest) {
  if (!item) return null;
  const [, kind, id] = LINK.exec(item.uri ?? '') ?? [];
  return {
    uri: item.uri,
    ids: [item.id, item.linked_from?.id].filter(Boolean), // 나라마다 같은 녹음의 번호가 바뀌어 올 수 있다.
    name: item.name,
    artists: (item.artists ?? []).map(({ name }) => name).join(', ') || item.show?.name || '',
    image: (item.album?.images ?? item.images ?? []).map(({ url }) => url).find((url) => url?.startsWith('https://')) ?? '',
    url: id ? `https://open.spotify.com/${kind}/${id}` : 'https://open.spotify.com/',
    ...rest,
  };
}

function onState(state) {
  if (state) {
    change(describe(state.track_window?.current_track, { paused: state.paused, local: true, where: '', locked: false }), null);
    return;
  }
  source = null; // 다른 기기로 옮겨 갔다.
  if (now?.local) change(null);
}

export function startSpotify() {
  if (!isConnected()) return;
  const fail = (text) => { device = null; change(now?.local ? null : now, new ApiError('SPOTIFY', text)); };
  window.onSpotifyWebPlaybackSDKReady = () => {
    player = new window.Spotify.Player({ name: '우리집 보드', getOAuthToken: (give) => { accessToken().then(give, (error) => change(now, error)); } });
    player.addListener('ready', ({ device_id: id }) => { device = id; problem = null; for (const run of watchers) run(); });
    player.addListener('not_ready', () => fail('스포티파이 연결이 끊겼습니다. 잠시 뒤 다시 이어집니다.'));
    player.addListener('initialization_error', () => fail('이 기기에서는 스포티파이를 바로 틀 수 없습니다.'));
    player.addListener('authentication_error', () => fail('스포티파이에 다시 로그인해 주세요.'));
    player.addListener('account_error', () => fail('스포티파이 프리미엄을 확인하지 못했습니다.'));
    player.addListener('playback_error', () => change(now, new ApiError('SPOTIFY', '이 곡을 재생하지 못했습니다.')));
    player.addListener('autoplay_failed', () => change(now, new ApiError('SPOTIFY', '소리가 막혔습니다. 듣기를 한 번 더 눌러 주세요.')));
    player.addListener('player_state_changed', onState);
    player.connect();
  };
  document.head.append(el('script', { src: SDK_URL, onerror: () => fail('스포티파이 재생 도구를 받지 못했습니다.') }));
  window.addEventListener('online', () => { if (!device) player?.connect(); });
  setInterval(look, POLL_MS);
  look();
}

// 폰이나 스피커에서 나오는 곡은 "내 음악"이 보일 때만 묻는다.
let looking = false;
export async function look() {
  if (looking || playingHere() || document.hidden || !isConnected() || !document.querySelector('.widget.player')) return;
  looking = true;
  try {
    const state = await callSpotify('GET', '/me/player');
    if (playingHere()) return; // 묻는 사이 여기서 틀었다.
    const here = state?.device?.id === device;
    if (here && now?.local) return;
    change(state?.item && !here ? describe(state.item, { paused: !state.is_playing, local: false, where: state.device?.name ?? '다른 기기', locked: Boolean(state.device?.is_restricted) }) : null, device ? null : problem);
  } catch (error) {
    if (error.code === 'LOGIN') change(null, error);
  } finally {
    looking = false;
  }
}

// 단추에서 부른다. 문제가 생기면 화면에 알리고 false를 준다.
async function attempt(run) {
  const awake = player?.activateElement(); // 아이패드는 손으로 누른 순간에만 소리를 허락하므로 기다리기 전에 부른다.
  try {
    await awake;
    await run();
    if (problem) change(now, null);
    return true;
  } catch (error) {
    change(now, error);
    return false;
  }
}

const here = () => {
  if (!device) throw problem ?? new ApiError('SPOTIFY', '스포티파이를 준비하고 있습니다. 잠시 뒤 다시 눌러 주세요.');
  return `device_id=${encodeURIComponent(device)}`;
};

// body: { uris } 또는 { context_uri }
export const play = (kind, body, { shuffle = false } = {}) => attempt(async () => {
  const at = here();
  const mix = () => callSpotify('PUT', `/me/player/shuffle?state=${shuffle}&${at}`).then(() => true, () => false);
  const mixed = await mix(); // 아직 켜지지 않은 기기면 안 될 수 있어, 튼 뒤 한 번 더 한다.
  const before = source;
  source = kind;
  try {
    await callSpotify('PUT', `/me/player/play?${at}`, body);
  } catch (error) {
    source = before;
    throw error;
  }
  if (!mixed) await mix();
});

export const toggle = () => attempt(async () => {
  if (now?.local) { await player.togglePlay(); return; }
  if (!now) return;
  await callSpotify('PUT', now.paused ? '/me/player/play' : '/me/player/pause');
  change({ ...now, paused: !now.paused });
});

export const pauseHere = () => { if (playingHere()) player.pause(); };

export const step = (forward) => attempt(async () => {
  if (now?.local) { await (forward ? player.nextTrack() : player.previousTrack()); return; }
  await callSpotify('POST', `/me/player/${forward ? 'next' : 'previous'}`);
  setTimeout(look, 700); // 바뀐 곡이 서버에 보일 때까지 잠깐 기다린다.
});

export const bringHere = () => attempt(async () => {
  here();
  source = 'mine';
  await callSpotify('PUT', '/me/player', { device_ids: [device], play: true });
});

export async function playlists() {
  const found = [];
  let page;
  do {
    page = await callSpotify('GET', `/me/playlists?limit=50&offset=${found.length}`);
    found.push(...page.items);
  } while (page.items.length && page.next && found.length < LIST_MAX);
  return found.filter(Boolean).map(({ uri, name, images, items, tracks }) => ({ uri, name, image: images?.at(-1)?.url ?? '', count: items?.total ?? tracks?.total }));
}
