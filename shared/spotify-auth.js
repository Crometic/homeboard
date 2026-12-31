import { ApiError } from './util.js';

// 스포티파이 로그인(PKCE). 비밀키가 필요 없다. 연결 정보는 이 기기에만 두고 가족 서버로 보내지 않는다.
const KEY = 'homeboard.spotify';
const LOGIN_KEY = 'homeboard.spotify.login'; // 로그인하러 나가 있는 동안만 둔다.
const SCOPES = 'streaming user-read-playback-state user-modify-playback-state playlist-read-private';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const EARLY_MS = 60_000; // 끝나기 1분 전에 미리 새로 받는다.
const LOGIN_DAYS = 180; // 스포티파이가 정한 기간. 새로 받아도 늘어나지 않는다.
export const REDIRECT_URL = new URL('../spotify/', import.meta.url).href; // 개발자 앱에 적은 주소와 글자까지 같아야 한다.

const read = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? null;
  } catch {
    return null;
  }
};
const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));

export const savedClientId = () => read(KEY)?.clientId ?? '';
export const isConnected = () => Boolean(read(KEY)?.refresh);
export const daysLeft = () => Math.ceil(((read(KEY)?.loginUntil ?? 0) - Date.now()) / 86_400_000);

export function disconnect() {
  localStorage.removeItem(KEY);
  localStorage.removeItem(LOGIN_KEY);
}

const base64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const random = () => base64Url(crypto.getRandomValues(new Uint8Array(48)));

export async function login(text) {
  const clientId = text.trim();
  if (!/^[0-9a-f]{32}$/i.test(clientId)) throw new ApiError('INVALID', 'Client ID는 영문과 숫자 32글자입니다. 다시 복사해 주세요.');
  const verifier = random();
  const state = random();
  const challenge = base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  write(LOGIN_KEY, { clientId, verifier, state });
  location.assign(`https://accounts.spotify.com/authorize?${new URLSearchParams({
    client_id: clientId, response_type: 'code', redirect_uri: REDIRECT_URL, scope: SCOPES, state, code_challenge_method: 'S256', code_challenge: challenge,
  })}`);
}

// 로그인하고 돌아온 주소면 연결을 마치고 true를 준다. 일회용 코드는 주소에서 바로 지운다.
export async function finishLogin() {
  const params = new URLSearchParams(location.search);
  if (!params.has('code') && !params.has('error')) return false;
  history.replaceState(null, '', location.pathname);
  const started = read(LOGIN_KEY);
  localStorage.removeItem(LOGIN_KEY);
  if (!started || params.get('state') !== started.state) throw new ApiError('LOGIN', '이 화면에서 시작한 로그인이 아닙니다. 여기서 다시 로그인해 주세요.');
  if (params.has('error')) throw new ApiError('LOGIN', params.get('error') === 'access_denied' ? '로그인을 취소했습니다.' : `스포티파이가 거절했습니다(${params.get('error')}).`);
  const reply = await ask({ grant_type: 'authorization_code', code: params.get('code'), redirect_uri: REDIRECT_URL, client_id: started.clientId, code_verifier: started.verifier });
  write(KEY, { clientId: started.clientId, ...tokens(reply), loginUntil: Date.now() + LOGIN_DAYS * 86_400_000 });
  return true;
}

const tokens = (reply) => ({ access: reply.access_token, accessUntil: Date.now() + reply.expires_in * 1000, ...(reply.refresh_token && { refresh: reply.refresh_token }) });

async function ask(fields) {
  let response;
  try {
    response = await fetch(TOKEN_URL, { method: 'POST', body: new URLSearchParams(fields) });
  } catch {
    throw new ApiError('NETWORK', '스포티파이에 연결하지 못했습니다. 인터넷을 확인해 주세요.');
  }
  const reply = await response.json().catch(() => ({}));
  if (response.ok && reply.access_token) return reply;
  throw new ApiError(reply.error === 'invalid_grant' ? 'LOGIN' : 'SPOTIFY', reply.error === 'invalid_grant' ? '스포티파이 로그인이 끝났습니다. 다시 로그인해 주세요.' : `스포티파이가 거절했습니다(${reply.error ?? response.status}).`);
}

// 쓸 수 있는 접속 토큰. 갱신하면 예전 갱신 토큰이 못 쓰게 될 수 있어 한 번에 하나만, 받은 즉시 바꿔 저장한다.
export async function accessToken({ renew = false } = {}) {
  const seen = read(KEY)?.access;
  const run = async () => {
    const saved = read(KEY);
    if (!saved?.refresh) throw new ApiError('LOGIN', '스포티파이에 다시 로그인해 주세요.');
    const usable = saved.access && saved.accessUntil - EARLY_MS > Date.now();
    if (usable && (!renew || saved.access !== seen)) return saved.access; // 기다리는 사이 다른 쪽이 새로 받았으면 그것을 쓴다.
    try {
      const fresh = tokens(await ask({ grant_type: 'refresh_token', refresh_token: saved.refresh, client_id: saved.clientId }));
      if (read(KEY)?.refresh !== saved.refresh) throw new ApiError('LOGIN', '스포티파이 연결이 바뀌었습니다.'); // 받는 사이 연결을 해제했다.
      write(KEY, { ...saved, ...fresh });
      return fresh.access;
    } catch (error) {
      if (error.code === 'LOGIN' && read(KEY)?.refresh === saved.refresh) write(KEY, { clientId: saved.clientId });
      throw error;
    }
  };
  return navigator.locks ? navigator.locks.request(KEY, run) : run();
}

let restUntil = 0; // 요청이 많다는 답을 받으면 이때까지 보내지 않는다.

export async function callSpotify(method, path, body) {
  if (Date.now() < restUntil) throw new ApiError('BUSY', '스포티파이가 잠시 쉬라고 합니다. 조금 뒤에 다시 눌러 주세요.');
  const send = async (renew) => {
    const token = await accessToken({ renew });
    try {
      return await fetch(`https://api.spotify.com/v1${path}`, { method, headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
    } catch {
      throw new ApiError('NETWORK', '스포티파이에 연결하지 못했습니다. 인터넷을 확인해 주세요.');
    }
  };
  let response = await send(false);
  if (response.status === 401) response = await send(true);
  const reply = await response.json().catch(() => null); // 성공하면 내용이 없을 때가 많다.
  if (response.ok) return response.status === 204 ? null : reply;
  if (response.status === 429) {
    restUntil = Date.now() + (Number(response.headers.get('Retry-After')) || 30) * 1000;
    throw new ApiError('BUSY', '스포티파이가 잠시 쉬라고 합니다. 조금 뒤에 다시 눌러 주세요.');
  }
  if (response.status === 404) throw new ApiError('DEVICE', '재생할 기기나 곡을 찾지 못했습니다.');
  if (response.status === 403) throw new ApiError('DENIED', `스포티파이가 허락하지 않았습니다(${reply?.error?.message ?? 403}).`);
  throw new ApiError('SPOTIFY', `스포티파이 오류(${response.status} ${reply?.error?.message ?? ''})`);
}
