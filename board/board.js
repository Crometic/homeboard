import { chooseAdapter, createApi } from '../shared/api.js';
import { openConnectionDialog } from '../shared/connection.js';
import { openMove } from '../shared/move.js';
import { enableOffline } from '../shared/offline.js';
import { startPolling } from '../shared/sync.js';
import { createClock, el, toHm, toYmd } from '../shared/util.js';
import { fetchWeather } from '../shared/weather.js';
import { isPacked, packPatch, timerAt } from '../shared/kids.js';
import { editItem, openDinner, openList } from './contents.js';
import { createEditor, minOf } from './edit.js';
import { hold } from './hold.js';
import { FRAMES } from './layout.js';
import { addPhotos, keepPhotos, photoKeys, photoUrl, removePhoto } from './photos.js';
import { createPlay } from './play.js';
import { layoutOf, readSettings, saveSettings } from './settings.js';
import { chime, readySound } from './sound.js';
import { dressSection, growToFit, readStack } from './stack.js';
import { WIDGETS } from './widgets/index.js';
import { isPlaying } from './widgets/music.js';
import { paintTimer } from './widgets/timer.js';

const NIGHT = { from: 23, to: 6 };
const STALE_MS = 3 * 60_000;
const WEATHER_MS = 30 * 60_000;
const TURN_MS = 10 * 60_000; // 사진 넘기기와 틀 자동 전환 간격
const RELOAD_HOUR = 4; // 새로 올린 화면 파일을 새벽에 한 번 받는다.
const HOUR_MS = 3_600_000;
const NARROW = matchMedia('(max-width: 1000px)'); // 폰과 세로 화면. board.css와 같은 값

const clock = createClock();
const api = createApi(chooseAdapter(clock));
// 데모와 실제 데이터가 섞이지 않도록 보관 이름을 나눈다.
const CACHE_KEY = `homeboard.cache.${api.mode}`;

const $ = (id) => document.getElementById(id);
const grid = $('grid');
const statusText = $('status');
const state = { data: null, dataAt: 0, weather: null, ...readCache() };
const play = createPlay(api.mode);
let settings = readSettings();
let photo = { node: null, key: null, count: 0 };
let heldUntil = 0; // 손으로 틀을 고르면 잠시 자동 전환을 쉰다.
let editing = false;
let notice = '';
let listing = null; // 열려 있는 전체 목록 창

function readCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function store(patch) {
  Object.assign(state, patch);
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('보관 실패', error);
  }
  render();
}

function changeSettings(patch) {
  settings = { ...settings, ...patch };
  try {
    saveSettings(settings);
  } catch (error) {
    console.warn('화면 설정 저장 실패', error);
  }
  draw();
}

// 좁은 화면은 한 줄로 늘어서므로 배치도 따로 갖는다. 고친 적이 없으면 가로 배치에 있는 위젯을 정해진 순서로 보여 준다.
function currentLayout() {
  const layout = layoutOf(settings, settings.frame, minOf);
  return NARROW.matches ? readStack(settings.stacks?.[settings.frame], WIDGETS.map(({ id }) => id), layout) : layout;
}

function saveLayout(layout) {
  const key = NARROW.matches ? 'stacks' : 'layouts';
  changeSettings({ [key]: { ...settings[key], [settings.frame]: layout } });
}

function renderWidget(item, ctx) {
  const { id, x, y, w, h } = item;
  const widget = WIDGETS.find((item) => item.id === id);
  const body = el('div', { class: 'body' });
  const section = el('section', { class: `widget ${id}` }, widget?.title ? el('h2', {}, widget.list ? el('button', { type: 'button', 'aria-haspopup': 'dialog' }, widget.title) : widget.title, widget.hold ? el('span', { class: 'sub' }, '길게 누르기') : null) : null, body);
  if (widget?.list && widget.hold) {
    hold(section, () => showList(widget.list));
  } else if (widget?.list) {
    section.classList.add('opens');
    // 위젯 안의 다른 단추와 줄은 저마다 할 일이 있다. 나머지 어디를 눌러도 전체 목록이 열린다.
    section.onclick = ({ target }) => { if (!target.closest('.body button, .body a')) showList(widget.list); };
  }
  if (NARROW.matches) dressSection(section, item);
  else section.style.gridArea = `${y + 1} / ${x + 1} / span ${h} / span ${w}`;
  grid.append(section); // 넘침 계산을 위해 먼저 화면에 붙인다.
  try {
    widget.render(body, ctx);
  } catch (error) {
    console.error(`위젯 오류: ${id}`, error);
    body.replaceChildren(el('p', { class: 'sub' }, '이 칸을 표시하지 못했습니다.'));
  }
  if (NARROW.matches && h) growToFit(section);
}

function draw() {
  const now = clock();
  const hour = now.getHours();
  document.body.classList.toggle('night', hour >= NIGHT.from || hour < NIGHT.to);
  document.body.dataset.border = settings.border;
  const scrolled = window.scrollY;
  grid.replaceChildren();
  const ctx = { data: state.data, weather: state.weather, photo, now, today: toYmd(now), toggleShopping, moveShopping, editItem: edit, addPhotos: pickPhotos, redraw: render, clock, play, togglePacked, startTimer, stopTimer };
  for (const item of currentLayout()) renderWidget(item, ctx);
  $('frames').replaceChildren(...FRAMES.map((frame) => el('button', {
    type: 'button', 'aria-pressed': String(frame.id === settings.frame), onclick: () => { heldUntil = clock().getTime() + TURN_MS; changeSettings({ frame: frame.id }); if (editing) editor.decorate(); },
  }, frame.title)));
  renderStatus(now);
  if (window.scrollY !== scrolled) window.scrollTo(0, scrolled); // 다시 그려도 보던 자리를 지킨다.
}

// 편집 중에는 다시 그리지 않는다. 끌고 있는 위젯이 사라지기 때문이다.
function render() {
  if (!editing) draw();
}

function renderStatus(now) {
  const stale = now.getTime() - state.dataAt > STALE_MS;
  const last = state.dataAt ? `마지막 갱신 ${toHm(new Date(state.dataAt))}` : '아직 불러오지 못했습니다';
  statusText.textContent = notice || (stale ? `연결 끊김, ${last}` : last);
  statusText.classList.toggle('hot', stale || Boolean(notice));
}

async function loadData() {
  let data;
  try {
    data = await api.snapshot();
  } catch (error) {
    // 가족코드가 바뀐 경우는 기다려도 낫지 않으므로 바로 알린다.
    if (error.code === 'AUTH') { notice = error.message; render(); }
    throw error;
  }
  notice = '';
  store({ data, dataAt: clock().getTime() });
  listing?.draw();
}

async function loadWeather() {
  store({ weather: await fetchWeather({ demo: api.mode === 'demo', now: clock() }) });
}

async function check(list, item, patch) {
  try {
    await api.update(list, item.id, patch);
    await loadData();
  } catch (error) {
    notice = `저장하지 못했습니다. ${error.message}`;
    render();
  }
}

const today = () => toYmd(clock());
const toggleShopping = (item) => check('shopping', item, { done: !item.done });
const togglePacked = (item) => check('kids', item, packPatch(!isPacked(item, today()), today()));

const timerNow = () => timerAt(play.timer, clock().getTime());
const timerRuns = () => timerNow()?.done === false;

let ticking;
function runTimer() {
  clearInterval(ticking);
  if (!timerRuns()) return;
  ticking = setInterval(() => {
    const state = timerNow();
    if (state && !state.done) { paintTimer(state); return; }
    clearInterval(ticking);
    if (state && settings.sound && !document.body.classList.contains('night')) chime();
    render();
  }, 1000);
}

// 가는 중에 다른 단추를 눌러도 처음 것이 그대로 간다.
function startTimer(minutes) {
  if (timerRuns()) return;
  readySound();
  play.timer = { start: clock().getTime(), minutes };
  runTimer();
  render();
}

function stopTimer() {
  play.timer = null;
  runTimer();
  render();
}

const reload = () => loadData().catch((error) => { notice = `저장했지만 새 내용을 불러오지 못했습니다. ${error.message}`; render(); });

function moveShopping(items) {
  openMove({ items, today: today(), api, onSaved: reload });
}

// 화면 편집 중에는 끌기만 받고 내용 창은 열지 않는다.
function showList(list) {
  if (editing || listing) return;
  listing = (list === 'dinner' ? openDinner : openList)(list, { getData: () => state.data, today, api, reload, onClose: () => { listing = null; } });
}

function edit(list, item) {
  if (!editing) editItem({ list, item, today: today(), api, onSaved: reload });
}

// 지금 보여 줄 사진을 고르고, 바뀌었을 때만 읽는다.
async function turnPhoto() {
  try {
    const keys = await photoKeys();
    const key = keys[Math.floor(clock().getTime() / TURN_MS) % keys.length] ?? null;
    if (key === photo.key && keys.length === photo.count) return;
    const node = key === null ? null : key === photo.key ? photo.node : el('img', { alt: '가족 사진', src: await photoUrl(key), onload: ({ target }) => target.classList.toggle('tall', target.naturalHeight > target.naturalWidth) });
    if (photo.node && photo.node !== node) URL.revokeObjectURL(photo.node.src);
    photo = { node, key, count: keys.length };
    refreshView();
  } catch (error) {
    console.warn('사진을 읽지 못함', error);
  }
}

function refreshView() {
  draw();
  if (editing) editor.decorate();
}

$('photo-files').onchange = async (event) => {
  const files = [...event.target.files];
  event.target.value = '';
  const failed = await addPhotos(files);
  await turnPhoto();
  if (failed) {
    const text = `사진 ${failed}장을 저장하지 못했습니다.`;
    if (editing) editor.say(text);
    else { notice = text; render(); }
  }
};
function pickPhotos() {
  $('photo-files').click();
}

const editor = createEditor({
  grid,
  panel: $('panel'),
  isNarrow: () => NARROW.matches,
  getLayout: currentLayout,
  setLayout: saveLayout,
  resetLayout: () => saveLayout(undefined),
  getSettings: () => settings,
  change: changeSettings,
  addPhotos: pickPhotos,
  removePhoto: async () => { if (photo.key !== null) { await removePhoto(photo.key); await turnPhoto(); } },
  photoCount: () => photo.count,
  done: () => setEditing(false),
});

function setEditing(on) {
  editing = on;
  document.body.classList.toggle('editing', on);
  $('panel').hidden = !on;
  refreshView();
  if (NARROW.matches) window.scrollTo(0, 0);
}

function turnFrame(now) {
  if (!settings.auto || editing || timerRuns() || now.getTime() < heldUntil) return;
  const frames = FRAMES.filter((frame) => frame.id !== 'photo' || photo.count);
  const next = frames[Math.floor(now.getTime() / TURN_MS) % frames.length].id;
  if (next !== settings.frame) changeSettings({ frame: next });
}

function tick() {
  const now = clock();
  if (now.getHours() === RELOAD_HOUR && performance.now() > 2 * HOUR_MS && navigator.onLine && !editing && !isPlaying() && !document.querySelector('dialog')) {
    location.reload();
    return;
  }
  turnFrame(now);
  render();
  turnPhoto();
  setTimeout(tick, 60_000 - (clock().getTime() % 60_000));
}

$('demo').hidden = api.mode !== 'demo';
$('connect').onclick = openConnectionDialog;
// 화면을 돌리면 칸에 맞춰 다시 접는다. 폰 주소창이 접힐 때처럼 높이만 바뀌면 넘어간다.
let width = innerWidth;
window.addEventListener('resize', () => {
  if (innerWidth === width) return;
  width = innerWidth;
  refreshView(); // 편집 중에 돌리면 그 방향의 배치를 이어서 고친다.
});
$('edit').onclick = () => setEditing(!editing);
$('edit-top').onclick = () => setEditing(true);
tick();
runTimer();
keepPhotos();
// 폰 편집 앱의 '보드 화면 편집'에서 오면 바로 편집을 연다.
const params = new URLSearchParams(location.search);
const wantsEdit = params.has('edit');
params.delete('edit');
$('contents').search = params;
if (wantsEdit) {
  history.replaceState(null, '', `${location.pathname}${String(params) ? `?${params}` : ''}`);
  setEditing(true);
}
startPolling(loadData);
startPolling(loadWeather, { interval: WEATHER_MS, maxInterval: WEATHER_MS });
window.addEventListener('load', enableOffline);
