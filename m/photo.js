import { shrinkImage } from '../shared/image.js';
import { suggestExpiry } from '../shared/shelf-life.js';
import { el, newId } from '../shared/util.js';
import { createSaver, openReview } from './review.js';

const MAX_PHOTOS = 4;
const MAX_SIDE = 1600;

const checkbox = (checked, name) => el('input', { type: 'checkbox', checked, 'aria-label': `${name} 반영` });
const qtyInput = (value, label) => el('input', { type: 'text', maxLength: 15, value, 'aria-label': label, placeholder: label });
const noteOf = (...parts) => {
  const text = parts.filter(Boolean).join(', ');
  return text ? el('span', { class: 'sub note' }, text) : null;
};

// 냉장고 사진: 넣을 것, 수량이 달라진 것, 안 보이는 것
export const STOCK = {
  ask: (ai, images, fridge) => ai.fridgeChanges(images, fridge),
  nothing: ['달라진 것이 없습니다', '문을 활짝 열고 칸마다 가까이 찍으면 더 잘 찾습니다.'],
  help: '맞는 것만 골라 주세요. 이름과 수량은 고칠 수 있습니다.',
  label: (count) => `고른 ${count}개 반영`,
  groups: [['add', '새로 넣을 것'], ['update', '수량이 달라진 것'], ['gone', '사진에 안 보이는 것 (고르면 목록에서 지움)']],
  row(change, { api, today }) {
    const { kind, item, category, storage, sure } = change;
    const id = newId(); // 번호를 미리 만들어 두면 저장이 끊겨 다시 보내도 두 번 들어가지 않는다.
    const check = checkbox(sure, change.name);
    const name = el('input', { type: 'text', maxLength: 40, value: change.name, 'aria-label': '이름', disabled: kind !== 'add' });
    const qty = qtyInput(change.qty, '수량');
    return {
      node: el('li', { class: 'change' }, check,
        kind === 'gone' ? el('span', { class: 'label' }, change.name) : el('div', { class: 'pair' }, name, qty),
        noteOf(kind === 'update' && `지금 목록: ${item.qty || '수량 없음'}`, !sure && kind !== 'gone' && '확실하지 않음')),
      chosen: () => check.checked,
      save() {
        if (kind === 'gone') return api.remove('fridge', item.id);
        if (kind === 'update') return api.update('fridge', item.id, { qty: qty.value.trim() });
        return api.add('fridge', {
          id, name: name.value.trim(), qty: qty.value.trim(), category, storage, boughtOn: today,
          expiresOn: suggestExpiry({ category, storage, boughtOn: today }), expirySource: 'auto',
        });
      },
    };
  },
};

// 쓴 재료나 빈 포장 사진: 뺄 것과 줄일 것, 목록에 없는 것
export const USED = {
  ask: (ai, images, fridge, today) => ai.usedChanges(images, fridge, today),
  nothing: ['쓴 재료를 찾지 못했습니다', '재료나 빈 포장이 한눈에 보이게 펼쳐 놓고 찍어 주세요.'],
  help: '맞는 것만 골라 주세요. 남은 수량은 고칠 수 있습니다. 뺀 것은 7일 안에 되살릴 수 있습니다.',
  label: (count) => `고른 ${count}개 빼기·줄이기`,
  groups: [['used', '냉장고에서 빼거나 줄일 것'], ['unknown', '냉장고 목록에 없는 것 (바꾸지 않음)']],
  row({ kind, name, item, gone, used, left, sure }, { api }) {
    if (kind === 'unknown') return { node: el('li', { class: 'change plain' }, el('span', { class: 'label' }, name)), chosen: () => false };
    const check = checkbox(sure, name);
    const action = el('select', { 'aria-label': `${name} 처리` }, el('option', { value: 'gone' }, '다 씀, 빼기'), el('option', { value: 'less' }, '일부 남음'));
    const rest = qtyInput(left, '남은 수량');
    action.value = gone ? 'gone' : 'less';
    rest.hidden = gone;
    // 손을 댄 줄은 고른 것으로 본다.
    action.addEventListener('change', () => { check.checked = true; rest.hidden = action.value === 'gone'; });
    rest.addEventListener('change', () => { check.checked = true; });
    return {
      node: el('li', { class: 'change' }, check, el('span', { class: 'label' }, name), el('div', { class: 'pair even wide-note' }, action, rest),
        noteOf(`지금 목록: ${item.qty || '수량 없음'}`, used && `쓴 양: ${used}`, !sure && '확실하지 않음')),
      chosen: () => check.checked,
      check: () => (action.value === 'less' && !rest.value.trim() ? `"${name}"의 남은 수량을 적어 주세요.` : ''),
      save: () => (action.value === 'gone' ? api.remove('fridge', item.id) : api.update('fridge', item.id, { qty: rest.value.trim() })),
    };
  },
};

// 재료 양 사진: 기존 양과 사진 양을 나란히 보여 준다. 미리 골라 두지 않고, 사람이 체크한 것만 바꾼다.
export const AMOUNT = {
  ask: (ai, images, fridge, today) => ai.amounts(images, fridge, today),
  nothing: ['재료를 찾지 못했습니다', '재료가 겹치지 않게 펼쳐 놓고 양이 보이게 찍어 주세요.'],
  title: '기존 양과 사진 양을 비교했습니다',
  help: '바꿀 것만 체크해 주세요. 사진 양은 고칠 수 있고, 체크하지 않은 것은 그대로 둡니다.',
  label: (count) => `체크한 ${count}개 바꾸기`,
  groups: [['differ', '재료별 양 (기존 양 → 사진 양)'], ['same', '양이 같은 것'], ['unknown', '냉장고 목록에 없는 것 (바꾸지 않음)']],
  row({ kind, name, item, qty, sure }, { api }) {
    if (kind !== 'differ') return { node: el('li', { class: 'change plain' }, el('span', { class: 'label' }, [name, qty].filter(Boolean).join(' '))), chosen: () => false };
    const check = checkbox(false, name);
    const amount = qtyInput(qty, '사진 양');
    amount.setAttribute('aria-label', `${name} 사진 양`);
    amount.addEventListener('change', () => { check.checked = true; }); // 손을 댄 줄은 고른 것으로 본다.
    return {
      node: el('li', { class: 'change' }, check, el('span', { class: 'label' }, name),
        el('div', { class: 'compare wide-note' }, el('span', {}, item.qty || '수량 없음'), el('span', {}, '→'), amount),
        noteOf(!qty && '사진에서 양을 알아보지 못함', !sure && '확실하지 않음')),
      chosen: () => check.checked,
      check: () => (amount.value.trim() ? '' : `"${name}"의 양을 적어 주세요.`),
      save: () => api.update('fridge', item.id, { qty: amount.value.trim() }),
    };
  },
};

// 사진 -> 제안 -> 사람이 확인 -> 고른 것만 저장. 고르지 않은 것은 아무것도 바꾸지 않는다.
export async function openPhotoReview({ mode, files, loadFridge, today, ai, api, onSaved }) {
  const { close, show, buttons } = openReview();
  await analyze();

  async function analyze() {
    const started = performance.now();
    const seconds = () => Math.round((performance.now() - started) / 1000);
    const progress = el('p', { class: 'sub' }, '보통 10초에서 30초쯤 걸립니다.');
    const timer = setInterval(() => { progress.textContent = `${seconds()}초째 살펴보고 있습니다. 보통 10초에서 30초쯤 걸립니다.`; }, 1000);
    show(el('h2', {}, '사진을 살펴보고 있습니다'), progress, buttons());
    let changes;
    try {
      const shrink = async () => {
        const images = [];
        for (const file of files.slice(0, MAX_PHOTOS)) images.push(await shrinkImage(file, MAX_SIDE).catch(() => { throw new Error('사진을 열지 못했습니다. 다른 사진을 골라 주세요.'); }));
        return images;
      };
      const [images, fridge] = await Promise.all([shrink(), loadFridge()]);
      changes = await mode.ask(ai, images, fridge, today);
    } catch (error) {
      show(el('h2', {}, '사진을 정리하지 못했습니다'), el('p', { class: 'error', role: 'alert' }, error.message), buttons(el('button', { type: 'button', class: 'primary', onclick: analyze }, '다시 시도')));
      return;
    } finally {
      clearInterval(timer);
    }
    if (changes.length) review(changes, seconds());
    else show(el('h2', {}, mode.nothing[0]), el('p', { class: 'sub' }, mode.nothing[1]), buttons());
  }

  function review(changes, took) {
    const rows = changes.map((change) => ({ kind: change.kind, ...mode.row(change, { api, today }) }));
    const saver = createSaver({ rows, label: mode.label, empty: '반영할 것을 골라 주세요', close, onSaved });
    show(
      el('h2', {}, mode.title ?? '이렇게 바꿀까요?'),
      el('p', { class: 'sub' }, `${ai.demo ? '데모라서 정해진 예시입니다. ' : ''}${mode.help} (${took}초 걸림)`),
      mode.groups.map(([kind, title]) => {
        const nodes = rows.filter((row) => row.kind === kind).map((row) => row.node);
        return nodes.length ? el('section', {}, el('h3', {}, title), el('ul', {}, nodes)) : null;
      }),
      saver.message,
      buttons(saver.submit),
    );
  }
}
