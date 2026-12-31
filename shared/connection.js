import { createGasAdapter } from './adapter-gas.js';
import { ApiError, el } from './util.js';

// 연결 정보는 이 기기에만 저장한다. 코드 저장소에는 주소도 가족코드도 넣지 않는다.
const KEY = 'homeboard.connection';

export function readConnection() {
  try {
    return JSON.parse(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

// 연결 문자열: "https://script.google.com/macros/s/.../exec#가족코드"
export function parseConnection(text) {
  // 메신저나 메모에서 복사하면 줄바꿈, 빈칸, 안 보이는 글자, 따옴표가 섞이기 쉽다.
  const [url, code = '', ...rest] = text.replace(/[\s\u200b-\u200f\u2060"'“”‘’]/g, '').split('#');
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url)) {
    throw new ApiError('INVALID', '주소 부분이 올바르지 않습니다. https://script.google.com 으로 시작하고 /exec 로 끝나야 합니다.');
  }
  if (!/^\w{16,}$/.test(code) || rest.length) {
    throw new ApiError('INVALID', '주소는 맞지만 가족코드 부분이 올바르지 않습니다. 주소 뒤에 #과 가족코드를 이어 붙여 주세요.');
  }
  return { url, code };
}

export function openConnectionDialog() {
  const input = el('textarea', { rows: 4, required: true, autocapitalize: 'off', spellcheck: false, 'aria-label': '연결 문자열' });
  const message = el('p', { role: 'alert' });
  const submit = el('button', { type: 'submit', class: 'primary' }, '연결');
  const finish = (connection) => {
    // 이전 연결에서 보관한 내용이 새 연결의 화면에 보이지 않게 지운다.
    localStorage.removeItem('homeboard.cache.live');
    if (connection) localStorage.setItem(KEY, JSON.stringify(connection));
    else localStorage.removeItem(KEY);
    location.replace(location.pathname);
  };
  const form = el('form', {
    async onsubmit(event) {
      event.preventDefault();
      submit.disabled = true;
      message.textContent = '연결을 확인하고 있습니다.';
      try {
        const connection = parseConnection(input.value);
        await createGasAdapter(connection).call('snapshot.get');
        finish(connection);
      } catch (error) {
        message.textContent = error.message;
        submit.disabled = false;
      }
    },
  },
  el('h2', {}, '연결 설정'),
  el('p', {}, readConnection() ? '지금 연결되어 있습니다. 바꾸려면 새 연결 문자열을 붙여 넣으세요.' : '설치 안내에서 만든 연결 문자열을 붙여 넣으세요.'),
  input,
  message,
  el('a', { class: 'sub', href: new URL('../spotify/', import.meta.url).href }, '스포티파이 연결 시험'),
  el('div', { class: 'buttons' },
    el('button', { type: 'button', onclick: () => dialog.close() }, '취소'),
    readConnection() ? el('button', { type: 'button', onclick: () => finish(null) }, '연결 해제') : null,
    submit));
  const dialog = el('dialog', { class: 'connection', onclose: () => dialog.remove() }, form);
  document.body.append(dialog);
  dialog.showModal();
}
