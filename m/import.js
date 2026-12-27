import { expiryStatus } from '../shared/shelf-life.js';
import { el, newId } from '../shared/util.js';
import { patchOf, readFoods, sameName } from './foods.js';
import { createSaver, openReview } from './review.js';
import { readSheets } from './sheet-file.js';

const TEMPLATES = [
  { label: '엑셀 양식 받기', name: '냉장고_양식.xlsx', path: 'templates/fridge.xlsx', type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  { label: 'CSV 양식 받기', name: '냉장고_양식.csv', path: 'templates/fridge.csv', type: 'text/csv' },
];
const ACTIONS = { add: '새로 넣기', skip: '건너뛰기', update: '파일 내용으로 바꾸기', extra: '하나 더 넣기' };

// 아이폰 홈 화면 앱에서는 내려받기가 막힐 수 있어 공유 창(파일에 저장)을 먼저 쓴다.
async function download({ name, path, type }) {
  const response = await fetch(path).catch(() => null);
  if (!response?.ok) throw new Error('양식을 받지 못했습니다. 인터넷을 확인하고 다시 눌러 주세요.');
  const file = new File([await response.blob()], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // 사용자가 공유 창을 닫았다.
    }
  }
  const url = URL.createObjectURL(file);
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

// 양식 받기 -> 파일 고르기 -> 미리보기 -> 확인한 것만 저장
export function openImport({ loadFridge, today, api, onSaved }) {
  const { close, show, buttons } = openReview();
  start();

  function start(problem = '') {
    const message = el('p', { class: 'error', role: 'alert' }, problem);
    const picker = el('input', {
      type: 'file', accept: '.xlsx,.csv,.txt', hidden: true,
      onchange: () => { if (picker.files.length) read(picker.files[0]); },
    });
    const templateButton = (template) => el('button', { type: 'button', onclick: () => download(template).catch((error) => { message.textContent = error.message; }) }, template.label);
    show(
      el('h2', {}, '엑셀·CSV로 한 번에 넣기'),
      el('p', {}, '양식에 식품을 한 줄에 하나씩 적어 올려 주세요. 저장하기 전에 먼저 보여 드립니다.'),
      el('p', { class: 'sub' }, '식품 이름만 꼭 적으면 됩니다. 날짜를 비우면 종류에 맞춰 제안합니다.'),
      el('div', { class: 'buttons' }, TEMPLATES.map(templateButton)),
      message,
      picker,
      buttons(el('button', { type: 'button', class: 'primary', onclick: () => picker.click() }, '채운 파일 고르기')),
    );
  }

  async function read(file) {
    show(el('h2', {}, '파일을 읽고 있습니다'), buttons());
    try {
      const [result, fridge] = await Promise.all([readSheets(file).then((sheets) => readFoods(sheets, today)), loadFridge()]);
      if (!result.foods.length && !result.wrong.length) throw new Error('적힌 식품이 없습니다. 제목 줄 아래에 적어 주세요.');
      preview(result, fridge);
    } catch (error) {
      start(error.message);
    }
  }

  function foodRow(food, earlier, fridge) {
    const { item, number } = food;
    const id = newId();
    const twin = earlier.find((other) => sameName(other.item.name, item.name));
    const old = fridge.find((other) => sameName(other.name, item.name));
    const choices = twin ? ['skip', 'extra'] : old ? ['skip', 'update', 'extra'] : ['add', 'skip'];
    const action = el('select', { 'aria-label': `${item.name} 처리` }, choices.map((value) => el('option', { value }, ACTIONS[value])));
    let same = '';
    if (twin) same = `파일의 ${twin.number}행과 이름이 같습니다`;
    else if (old) same = `이미 있음: ${[old.qty || '수량 없음', expiryStatus(old, today).label].filter(Boolean).join(', ')}`;
    const status = expiryStatus(item, today);
    return {
      same,
      action,
      choices,
      node: el('li', { class: 'change food' },
        el('span', { class: 'label' }, [item.name, item.qty].filter(Boolean).join(' ')), action,
        el('span', { class: 'sub note' }, `${number}행: ${item.storage}, ${status.level === 'none' ? '날짜 없음' : status.label}`),
        same ? el('span', { class: 'hot note' }, same) : null),
      chosen: () => action.value !== 'skip',
      save: () => (action.value === 'update' ? api.update('fridge', old.id, patchOf(food)) : api.add('fridge', { id, ...item })),
    };
  }

  function preview({ foods, wrong }, fridge) {
    const rows = foods.map((food, index) => foodRow(food, foods.slice(0, index), fridge));
    const saver = createSaver({ rows, label: (count) => `${count}개 저장`, empty: '저장할 것이 없습니다', close, onSaved });
    const same = rows.filter((row) => row.same);
    const all = el('select', {
      'aria-label': '겹치는 것 한꺼번에 처리',
      onchange() {
        for (const row of same) if (!row.action.disabled) row.action.value = row.choices.includes(all.value) ? all.value : 'skip';
        saver.refresh();
      },
    }, ['skip', 'update', 'extra'].map((value) => el('option', { value }, `모두 ${ACTIONS[value]}`)));
    const part = (title, nodes, extra = null) => (nodes.length ? el('section', {}, el('h3', {}, `${title} ${nodes.length}개`), extra, el('ul', {}, nodes)) : null);
    show(
      el('h2', {}, '이렇게 넣을까요?'),
      el('p', { class: 'sub' }, '아직 저장하지 않았습니다. 확인한 뒤 맨 아래 버튼을 눌러 주세요.'),
      part('고쳐야 하는 줄 (저장하지 않음)', wrong.map(({ number, name, problems }) => el('li', { class: 'change plain' },
        el('span', { class: 'label' }, `${number}행 ${name}`), el('span', { class: 'hot' }, `${problems.join('. ')}.`)))),
      part('이름이 겹치는 것', same.map((row) => row.node), same.length > 1 ? all : null),
      part('새로 넣을 것', rows.filter((row) => !row.same).map((row) => row.node)),
      saver.message,
      buttons(el('button', { type: 'button', onclick: () => start() }, '다른 파일'), saver.submit),
    );
  }
}
