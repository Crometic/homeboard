import { guessCategory, suggestExpiry } from './shelf-life.js';
import { el } from './util.js';

const CLOSE_MS = 5 * 60_000; // 늘 켜 두는 보드에서 열어 둔 채 잊어도 닫힌다.
const SAVES_AT_ONCE = 4;

// 장보기에서 냉장고로. 번호를 장보기 번호와 고친 시각으로 정해, 끊겨서 다시 보내거나 두 기기에서 눌러도 한 번만 들어간다.
export function toFridge({ id, updatedAt, name, qty }, today) {
  const category = guessCategory(name);
  return {
    id: `${id}-${Date.parse(updatedAt).toString(36)}`, name, qty, category, storage: '냉장', boughtOn: today,
    expiresOn: suggestExpiry({ category, storage: '냉장', boughtOn: today }), expirySource: 'auto',
  };
}

// 체크한 장보기를 냉장고로 보낼지 지울지 묻는 창. 단추를 누르기 전에는 아무것도 바뀌지 않는다.
// onSaved(글)은 하나라도 옮기거나 지운 뒤에 불린다.
export function openMove({ items, today, api, onSaved }) {
  const close = () => dialog.close();
  const message = el('p', { class: 'hot', role: 'alert', hidden: true });
  const rows = items.map((item) => {
    const check = el('input', { type: 'checkbox', checked: true });
    return { item, check, node: el('li', {}, el('label', {}, check, el('span', {}, item.qty ? `${item.name} ${item.qty}` : item.name))) };
  });
  let left = rows;
  const chosen = () => left.filter(({ check }) => check.checked);

  const run = async (save, done) => {
    const picked = chosen();
    const waiting = [...picked];
    let problem = null;
    for (const action of actions) action.disabled = true;
    for (const { check } of left) check.disabled = true;
    message.hidden = true;
    const work = async () => {
      while (waiting.length && !problem) {
        const row = waiting.shift();
        try {
          await save(row.item);
          left = left.filter((other) => other !== row);
          row.node.remove();
        } catch (error) {
          problem ??= error;
        }
      }
    };
    await Promise.all(Array.from({ length: SAVES_AT_ONCE }, work));
    for (const { check } of left) check.disabled = false;
    refresh();
    if (problem) {
      message.textContent = `저장하지 못한 것이 있습니다. ${problem.message} 남은 것은 다시 눌러 주세요.`;
      message.hidden = false;
    } else if (!left.length) close();
    const count = picked.filter((row) => !left.includes(row)).length;
    if (count) onSaved(`${count}개를 ${done}`);
  };
  const button = (label, name, save, done) => el('button', { type: 'button', class: name, onclick: () => run(save, done) }, label);
  const actions = [
    button('삭제', '', (item) => api.remove('shopping', item.id), '지웠습니다.'),
    button('냉장고로 보내기', 'primary', async (item) => {
      await api.add('fridge', toFridge(item, today)); // 먼저 넣고 나서 지워야 끊겨도 사라지지 않는다.
      await api.remove('shopping', item.id);
    }, '냉장고로 보냈습니다.'),
  ];
  const refresh = () => { for (const action of actions) action.disabled = !chosen().length; };

  const dialog = el('dialog', {
    class: 'connection move',
    'aria-label': '장보기 이동',
    onclose: () => { clearTimeout(timer); dialog.remove(); },
  }, el('form', { onsubmit: (event) => event.preventDefault(), onchange: refresh },
    el('h2', {}, '어디로 옮길까요?'),
    el('p', { class: 'sub' }, '고른 것만 옮기거나 지웁니다. 냉장고에는 먹어야 할 날짜를 제안해 넣고, 지운 것은 7일 안에 폰에서 되살릴 수 있습니다.'),
    el('ul', {}, rows.map(({ node }) => node)),
    message,
    el('div', { class: 'buttons' }, el('button', { type: 'button', onclick: close }, '닫기'), actions)));
  const timer = setTimeout(close, CLOSE_MS);
  document.body.append(dialog);
  dialog.showModal();
}
