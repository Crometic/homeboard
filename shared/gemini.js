import { ApiError } from './util.js';

// 제미나이 키는 넣은 폰에만 저장하고 구글에만 보낸다. 우리 서버, 시트, 코드 저장소에는 두지 않는다.
const KEY = 'homeboard.gemini';
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
const MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite']; // 앞의 모델이 바쁘거나 없어지거나 늦으면 다음 모델을 쓴다.
const TIMEOUT_MS = 90_000;
const PATIENCE_MS = 12_000; // 이만큼 기다려도 답이 없으면 다음 모델에도 함께 묻고 먼저 온 답을 쓴다.

export const readKey = () => localStorage.getItem(KEY) ?? '';
export const removeKey = () => localStorage.removeItem(KEY);

async function request(path, key, body, signal = AbortSignal.timeout(TIMEOUT_MS)) {
  let response;
  let reply;
  try {
    response = await fetch(BASE + path, {
      method: body ? 'POST' : 'GET',
      headers: { 'x-goog-api-key': key, ...(body && { 'Content-Type': 'application/json' }) },
      body: body && JSON.stringify(body),
      credentials: 'omit',
      signal,
    });
    reply = await response.json();
  } catch {
    throw new ApiError('NETWORK', '제미나이에 연결하지 못했습니다. 인터넷을 확인하고 다시 시도해 주세요.');
  }
  if (response.ok) return reply;
  const invalidKey = reply.error?.details?.some((detail) => detail.reason === 'API_KEY_INVALID');
  if (invalidKey || response.status === 401 || response.status === 403) throw new ApiError('AUTH', '제미나이 키를 확인해 주세요. 방금 만든 키라면 1분 뒤에 다시 해 보세요.');
  if (response.status === 429) throw new ApiError('BUSY', '제미나이 사용 한도를 넘었습니다. 잠시 뒤 다시 시도해 주세요.');
  if (response.status === 404 || response.status >= 500) throw new ApiError('BUSY', '제미나이가 지금 답하지 못합니다. 잠시 뒤 다시 시도해 주세요.');
  throw new ApiError('SERVER', '제미나이가 요청을 처리하지 못했습니다.');
}

// 키가 맞는지 요금이 들지 않는 모델 정보 조회로 확인한 뒤에만 저장한다.
export async function saveKey(text) {
  const key = text.trim();
  if (!/^[\x21-\x7e]{20,}$/.test(key)) throw new ApiError('INVALID', '키 전체를 빈칸 없이 붙여 넣어 주세요.');
  await request(MODELS[0], key);
  localStorage.setItem(KEY, key);
}

// 정해진 모양(schema)의 JSON으로 답을 받는다. images: JPEG Blob 목록
export async function askGemini(prompt, schema, images = []) {
  const parts = await Promise.all(images.map(async (blob) => ({ inlineData: { mimeType: 'image/jpeg', data: await toBase64(blob) } })));
  const body = {
    contents: [{ role: 'user', parts: [...parts, { text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema, thinkingConfig: { thinkingLevel: 'LOW' } },
  };
  const stop = new AbortController();
  const timers = [setTimeout(() => stop.abort(), TIMEOUT_MS)];
  const patience = new Promise((resolve) => { timers.push(setTimeout(resolve, PATIENCE_MS)); });
  const ask = async (model) => {
    const reply = await request(`${model}:generateContent`, readKey(), body, stop.signal);
    const text = (reply.candidates?.[0]?.content?.parts ?? []).filter((part) => !part.thought).map((part) => part.text ?? '').join('');
    try {
      return JSON.parse(text);
    } catch {
      throw new ApiError('SERVER', '제미나이의 답을 읽지 못했습니다. 다시 시도해 주세요.');
    }
  };
  const first = ask(MODELS[0]);
  const second = (async () => {
    const early = await Promise.race([first.then((answer) => ({ answer })), patience]).catch((error) => {
      if (error.code !== 'BUSY') throw error; // 키나 인터넷 문제는 다른 모델에 물어도 같다.
    });
    return early ? early.answer : ask(MODELS[1]);
  })();
  try {
    return await Promise.any([first, second]);
  } catch (error) {
    throw error.errors.at(-1);
  } finally {
    stop.abort(); // 늦은 쪽은 그만 받는다.
    timers.forEach(clearTimeout);
  }
}

function toBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
