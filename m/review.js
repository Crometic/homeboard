import { el } from '../shared/util.js';

const SAVES_AT_ONCE = 4; // 서버 왕복이 한 번에 2초쯤 걸려 여러 개를 함께 보낸다.

// 제안을 보여 주고 고른 것만 저장하는 창. 그냥 닫으면 아무것도 바뀌지 않는다.
export function openReview() {
  const dialog = el('dialog', { class: 'review', onclose: () => dialog.remove() });
  const close = () => dialog.close();
  document.body.append(dialog);
  dialog.showModal();
  return {
    close,
    show: (...nodes) => { dialog.replaceChildren(el('form', { onsubmit: (event) => event.preventDefault() }, nodes)); dialog.scrollTop = 0; },
    buttons: (...nodes) => el('div', { class: 'buttons' }, el('button', { type: 'button', onclick: close }, '닫기'), nodes),
  };
}

// rows: [{ node, chosen(), check?(), save() }]. check는 저장하기 전에 고칠 점을 글로 돌려준다.
// onSaved(개수): 모두 저장하면 그 개수, 중간에 멈추면 0
export function createSaver({ rows, label, empty, close, onSaved }) {
  const message = el('p', { class: 'error', role: 'alert', hidden: true });
  const submit = el('button', { type: 'button', class: 'primary', onclick: apply });
  const left = new Set(rows);
  let busy = false;
  const chosen = () => rows.filter((row) => left.has(row) && row.chosen());
  const say = (text) => { message.textContent = text; message.hidden = !text; };
  const refresh = () => {
    if (busy) return;
    const { length } = chosen();
    submit.textContent = length ? label(length) : empty;
    submit.disabled = !length;
  };
  for (const row of rows) row.node.addEventListener('change', refresh);
  refresh();

  async function apply() {
    const waiting = chosen();
    const wrong = waiting.map((row) => row.check?.()).find(Boolean);
    say(wrong ?? '');
    if (wrong) return;
    busy = true;
    submit.disabled = true;
    const total = waiting.length;
    let done = 0;
    let problem = null;
    const progress = () => { submit.textContent = `저장하는 중 (${done}/${total})`; };
    progress();
    const work = async () => {
      while (waiting.length && !problem) {
        const row = waiting.shift();
        try {
          await row.save();
        } catch (error) {
          problem ??= error;
          return;
        }
        // 저장된 것은 바로 빼서, 중간에 끊겨도 남은 것만 다시 보낸다.
        left.delete(row);
        row.node.classList.add('saved');
        for (const input of row.node.querySelectorAll('input, select')) input.disabled = true;
        done += 1;
        progress();
      }
    };
    await Promise.all(Array.from({ length: SAVES_AT_ONCE }, work));
    busy = false;
    if (problem) {
      refresh();
      say(`${done}개를 저장한 뒤 멈췄습니다. ${problem.message} 남은 것은 다시 눌러 주세요.`);
      onSaved(0);
      return;
    }
    close();
    onSaved(done);
  }

  return { message, submit, refresh };
}
