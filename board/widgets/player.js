import { showDialog } from '../../shared/editor.js';
import { el } from '../../shared/util.js';
import * as spotify from '../spotify.js';

const IDLE_MS = 5 * 60_000;
const CONNECT_URL = '../spotify/';
let shuffle = false;

// 스포티파이 표시(상표 규정에 따라 모양을 바꾸지 않고 한 가지 색으로만 쓴다)
export const mark = () => {
  const box = el('span', { class: 'mark', 'aria-hidden': 'true' });
  box.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"/></svg>';
  return box;
};

// 화면은 1분마다 새로 그리지만 앨범 그림은 곡이 바뀔 때만 받는다.
const covers = new Map();
export function cover(place, url) {
  if (!url) return null;
  const kept = covers.get(place);
  if (kept?.src === url) return kept;
  const node = el('img', { class: 'cover-art', alt: '', src: url });
  covers.set(place, node);
  return node;
}

async function openPlaylists() {
  const list = el('ul', {}, el('li', { class: 'sub' }, '불러오는 중입니다.'));
  const message = el('p', { class: 'error', role: 'alert', hidden: true });
  const say = (text) => { message.textContent = text; message.hidden = false; };
  const mix = el('button', { type: 'button', class: 'mix', 'aria-pressed': String(shuffle), onclick: () => { shuffle = !shuffle; mix.setAttribute('aria-pressed', String(shuffle)); } }, '섞어 듣기');
  const dialog = showDialog({
    label: '재생목록',
    name: 'listing playlists',
    idle: IDLE_MS,
    content: el('form', { onsubmit: (event) => event.preventDefault() },
      el('h2', {}, mark(), '내 재생목록'),
      message,
      el('div', { class: 'scroll' }, list),
      el('div', { class: 'buttons' }, mix, el('button', { type: 'button', class: 'primary', autofocus: true, onclick: () => dialog.close() }, '닫기'))),
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  try {
    const found = await spotify.playlists();
    list.replaceChildren(...found.map(({ uri, name, image, count }) => el('li', {}, el('button', {
      type: 'button',
      onclick: async ({ currentTarget }) => {
        currentTarget.disabled = true;
        if (await spotify.play('mine', { context_uri: uri }, { shuffle })) dialog.close();
        else say(spotify.trouble()?.message ?? '재생하지 못했습니다.');
        currentTarget.disabled = false;
      },
    }, image ? el('img', { class: 'cover-art', alt: '', loading: 'lazy', src: image }) : el('span', { class: 'cover-art' }), el('span', {}, name), Number.isFinite(count) ? el('span', { class: 'sub' }, `${count}곡`) : null))));
    if (!found.length) list.replaceChildren(el('li', { class: 'sub' }, '스포티파이 앱에서 재생목록을 만들면 여기에 나옵니다.'));
  } catch (error) {
    list.replaceChildren();
    say(error.message);
  }
}

export default {
  id: 'player',
  title: '내 음악',
  min: { w: 9, h: 6 },
  render(body) {
    const trouble = spotify.trouble();
    if (!spotify.connected()) {
      body.append(el('p', {}, trouble?.message ?? '스포티파이 프리미엄을 연결하면 내 재생목록을 여기서 들을 수 있습니다.'), el('a', { class: 'soft join', href: CONNECT_URL }, '스포티파이 연결'));
      return;
    }
    const now = spotify.current();
    const button = (label, onclick) => el('button', { type: 'button', class: 'soft', onclick }, label);
    body.append(el('button', { type: 'button', class: 'next', 'aria-haspopup': 'dialog', onclick: openPlaylists }, '재생목록'));
    if (!now) {
      body.append(el('p', { class: 'sub hint' }, '재생목록을 눌러 들을 음악을 고르세요.'));
    } else {
      body.append(
        el('div', { class: 'track' }, cover('widget', now.image),
          el('div', {}, el('p', { class: 'dish clamp two' }, now.name), el('p', { class: 'sub oneline' }, now.artists), now.local ? null : el('p', { class: 'where oneline' }, `${now.where}에서 ${now.paused ? '멈춤' : '재생 중'}`))),
        now.locked ? el('p', { class: 'sub' }, '이 기기는 보드에서 조작할 수 없습니다.') : el('div', { class: 'controls' },
          button('이전', () => spotify.step(false)), button(now.paused ? '이어 듣기' : '멈추기', spotify.toggle), button('다음', () => spotify.step(true)),
          now.local ? null : button('여기서 듣기', spotify.bringHere)),
        el('a', { class: 'open-spotify', href: now.url, target: '_blank', rel: 'noopener noreferrer' }, mark(), 'OPEN SPOTIFY'));
    }
    if (trouble) body.append(el('p', { class: 'error', role: 'status' }, trouble.message));
  },
};
