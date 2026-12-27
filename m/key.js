import { readKey, removeKey, saveKey } from '../shared/gemini.js';
import { el } from '../shared/util.js';

// 제미나이 키 넣기. onSaved는 키를 새로 저장했을 때만 부른다.
export function openKeyDialog(onSaved) {
  const saved = Boolean(readKey());
  const input = el('input', { type: 'text', class: 'secret', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: false, 'aria-label': '제미나이 키' });
  const message = el('p', { role: 'alert' });
  const submit = el('button', { type: 'submit', class: 'primary' }, '확인하고 저장');
  const form = el('form', {
    async onsubmit(event) {
      event.preventDefault();
      submit.disabled = true;
      message.textContent = '키를 확인하고 있습니다.';
      try {
        await saveKey(input.value);
        dialog.close();
        onSaved?.();
      } catch (error) {
        message.textContent = error.message;
        submit.disabled = false;
      }
    },
  },
  el('h2', {}, '제미나이 키'),
  el('p', {}, saved ? '이 폰에 키가 저장되어 있습니다. 바꾸려면 새 키를 붙여 넣으세요.' : '사진으로 냉장고를 정리하고 저녁 메뉴를 추천받을 때 씁니다.'),
  el('p', { class: 'sub' }, '키는 이 폰에만 저장됩니다. 구글 약관에 따라 만 18세 이상 어른의 폰에만 넣어 주세요. 무료 키로 보낸 사진과 글은 구글이 서비스 개선에 쓰고 사람이 볼 수 있으니, 얼굴이나 서류가 나오지 않게 찍어 주세요.'),
  el('a', { href: 'https://aistudio.google.com/apikey', target: '_blank', rel: 'noopener' }, '키 만들기 (Google AI Studio)'),
  input,
  message,
  el('div', { class: 'buttons' },
    el('button', { type: 'button', onclick: () => dialog.close() }, '취소'),
    saved ? el('button', { type: 'button', onclick: () => { removeKey(); dialog.close(); } }, '키 지우기') : null,
    submit));
  const dialog = el('dialog', { class: 'connection', onclose: () => dialog.remove() }, form);
  document.body.append(dialog);
  dialog.showModal();
}
