import { shrinkImage } from '../shared/image.js';
import { suggestExpiry } from '../shared/shelf-life.js';
import { el, newId } from '../shared/util.js';

const MAX_PHOTOS = 4;
const MAX_SIDE = 1600;
const SAVES_AT_ONCE = 4; // 서버 왕복이 한 번에 2초쯤 걸려 여러 개를 함께 보낸다.
const GROUPS = [['add', '새로 넣을 것'], ['update', '수량이 달라진 것'], ['gone', '사진에 안 보이는 것 (고르면 목록에서 지움)']];

// 사진 -> 제안 -> 사람이 확인 -> 고른 것만 저장. 고르지 않은 것은 아무것도 바꾸지 않는다.
export async function openPhotoReview({ files, loadFridge, today, ai, api, onSaved }) {
  const dialog = el('dialog', { class: 'review', onclose: () => dialog.remove() });
  const close = () => dialog.close();
  const buttons = (...nodes) => el('div', { class: 'buttons' }, el('button', { type: 'button', onclick: close }, '닫기'), nodes);
  const show = (...nodes) => dialog.replaceChildren(el('form', { onsubmit: (event) => event.preventDefault() }, nodes));
  document.body.append(dialog);
  dialog.showModal();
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
      changes = await ai.fridgeChanges(images, fridge);
    } catch (error) {
      show(el('h2', {}, '사진을 정리하지 못했습니다'), el('p', { class: 'error', role: 'alert' }, error.message), buttons(el('button', { type: 'button', class: 'primary', onclick: analyze }, '다시 시도')));
      return;
    } finally {
      clearInterval(timer);
    }
    if (changes.length) review(changes, seconds());
    else show(el('h2', {}, '달라진 것이 없습니다'), el('p', { class: 'sub' }, '문을 활짝 열고 칸마다 가까이 찍으면 더 잘 찾습니다.'), buttons());
  }

  function review(changes, took) {
    // 번호를 미리 만들어 두면 저장이 끊겨 다시 보내도 두 번 들어가지 않는다.
    const rows = changes.map((change) => {
      const check = el('input', { type: 'checkbox', checked: change.sure, 'aria-label': `${change.name} 반영` });
      const name = el('input', { type: 'text', maxLength: 40, value: change.name, 'aria-label': '이름', disabled: change.kind !== 'add' });
      const qty = el('input', { type: 'text', maxLength: 15, value: change.qty, 'aria-label': '수량', placeholder: '수량' });
      const before = change.kind === 'update' ? `지금 목록: ${change.item.qty || '수량 없음'}` : '';
      const note = [before, change.sure || change.kind === 'gone' ? '' : '확실하지 않음'].filter(Boolean).join(', ');
      const node = el('li', { class: 'change' }, check,
        change.kind === 'gone' ? el('span', { class: 'label' }, change.name) : el('div', { class: 'pair' }, name, qty),
        note ? el('span', { class: 'sub note' }, note) : null);
      return { change, id: newId(), check, name, qty, node };
    });
    const message = el('p', { class: 'error', role: 'alert', hidden: true });
    const submit = el('button', { type: 'button', class: 'primary', onclick: apply });
    const count = () => {
      const chosen = rows.filter((row) => row.check.checked).length;
      submit.textContent = chosen ? `고른 ${chosen}개 반영` : '반영할 것을 골라 주세요';
      submit.disabled = !chosen;
    };
    rows.forEach((row) => row.check.addEventListener('change', count));
    count();
    show(
      el('h2', {}, '이렇게 바꿀까요?'),
      el('p', { class: 'sub' }, `${ai.demo ? '데모라서 정해진 예시입니다. ' : ''}맞는 것만 골라 주세요. 이름과 수량은 고칠 수 있습니다. (${took}초 걸림)`),
      GROUPS.map(([kind, label]) => {
        const nodes = rows.filter((row) => row.change.kind === kind).map((row) => row.node);
        return nodes.length ? el('section', {}, el('h3', {}, label), el('ul', {}, nodes)) : null;
      }),
      message,
      buttons(submit),
    );

    async function save({ change, id, name, qty }) {
      if (change.kind === 'gone') return api.remove('fridge', change.item.id);
      if (change.kind === 'update') return api.update('fridge', change.item.id, { qty: qty.value.trim() });
      const { category, storage } = change;
      return api.add('fridge', {
        id, name: name.value.trim(), qty: qty.value.trim(), category, storage, boughtOn: today,
        expiresOn: suggestExpiry({ category, storage, boughtOn: today }), expirySource: 'auto',
      });
    }

    async function apply() {
      submit.disabled = true;
      submit.textContent = '저장하는 중';
      const waiting = rows.filter(({ check }) => check.checked);
      let done = 0;
      let problem = null;
      const work = async () => {
        while (waiting.length && !problem) {
          const row = waiting.shift();
          try {
            await save(row);
          } catch (error) {
            problem ??= error;
            return;
          }
          // 저장된 것은 바로 빼서, 중간에 끊겨도 남은 것만 다시 보낸다.
          row.check.checked = false;
          row.check.disabled = true;
          row.node.classList.add('saved');
          done += 1;
        }
      };
      await Promise.all(Array.from({ length: SAVES_AT_ONCE }, work));
      if (problem) {
        message.textContent = `${done}개를 저장한 뒤 멈췄습니다. ${problem.message} 남은 것은 다시 눌러 주세요.`;
        message.hidden = false;
        count();
        onSaved(0);
        return;
      }
      close();
      onSaved(done);
    }
  }
}
