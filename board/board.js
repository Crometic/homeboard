import { chooseAdapter, createApi } from '../shared/api.js';
import { openConnectionDialog } from '../shared/connection.js';
import { enableOffline } from '../shared/offline.js';
import { startPolling } from '../shared/sync.js';
import { createClock, el, toHm, toYmd } from '../shared/util.js';
import { fetchWeather } from '../shared/weather.js';
import { DEFAULT_LAYOUT } from './layout.js';
import { WIDGETS } from './widgets/index.js';

const NIGHT = { from: 23, to: 6 };
const STALE_MS = 3 * 60_000;
const WEATHER_MS = 30 * 60_000;

const clock = createClock();
const api = createApi(chooseAdapter(clock));
// 데모와 실제 데이터가 섞이지 않도록 보관 이름을 나눈다.
const CACHE_KEY = `homeboard.cache.${api.mode}`;

const grid = document.getElementById('grid');
const statusText = document.getElementById('status');
const state = { data: null, dataAt: 0, weather: null, ...readCache() };
let notice = '';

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

function renderWidget({ id, x, y, w, h }, ctx) {
  const widget = WIDGETS.find((item) => item.id === id);
  const body = el('div', { class: 'body' });
  const section = el('section', { class: `widget ${id}` }, widget?.title ? el('h2', {}, widget.title) : null, body);
  section.style.gridArea = `${y + 1} / ${x + 1} / span ${h} / span ${w}`;
  grid.append(section); // 넘침 계산을 위해 먼저 화면에 붙인다.
  try {
    widget.render(body, ctx);
  } catch (error) {
    console.error(`위젯 오류: ${id}`, error);
    body.replaceChildren(el('p', { class: 'sub' }, '이 칸을 표시하지 못했습니다.'));
  }
}

function render() {
  const now = clock();
  const hour = now.getHours();
  document.body.classList.toggle('night', hour >= NIGHT.from || hour < NIGHT.to);
  grid.replaceChildren();
  const ctx = { data: state.data, weather: state.weather, now, today: toYmd(now), toggleShopping };
  for (const place of DEFAULT_LAYOUT) renderWidget(place, ctx);
  renderStatus(now);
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
}

async function loadWeather() {
  store({ weather: await fetchWeather({ demo: api.mode === 'demo', now: clock() }) });
}

async function toggleShopping(item) {
  try {
    await api.update('shopping', item.id, { done: !item.done });
    await loadData();
  } catch (error) {
    notice = `저장하지 못했습니다. ${error.message}`;
    render();
  }
}

function tick() {
  render();
  setTimeout(tick, 60_000 - (clock().getTime() % 60_000));
}

document.getElementById('demo').hidden = api.mode !== 'demo';
document.getElementById('connect').onclick = openConnectionDialog;
tick();
startPolling(loadData);
startPolling(loadWeather, { interval: WEATHER_MS, maxInterval: WEATHER_MS });
window.addEventListener('load', enableOffline);
