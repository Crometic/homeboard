import { ApiError } from './util.js';

const TIMEOUT_MS = 30_000;
const RETRY_MS = 1500;

// Apps Script 웹앱 호출: call(action, payload) -> Promise<data>
export function createGasAdapter({ url, code }) {
  return {
    mode: 'live',
    async call(action, payload = {}, retry = true) {
      let text;
      try {
        // 머리글을 따로 넣지 않으면 text/plain으로 보내져 브라우저의 사전 확인 요청(preflight)이 생기지 않는다.
        const response = await fetch(url, {
          method: 'POST',
          body: JSON.stringify({ code, action, payload }),
          credentials: 'omit',
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        text = await response.text();
      } catch {
        throw new ApiError('NETWORK', '인터넷 연결을 확인해 주세요.');
      }
      let result;
      try {
        result = JSON.parse(text);
      } catch {
        // 구글이 JSON 대신 안내 페이지를 보낸 경우다. 잠깐의 장애일 수 있어 한 번만 다시 묻는다.
        // 항목마다 ID가 있어 같은 요청이 두 번 가도 한 건만 남는다.
        if (retry) {
          await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
          return this.call(action, payload, false);
        }
        throw new ApiError('SERVER', '서버 응답을 읽지 못했습니다. 잠시 뒤 다시 시도하고, 계속되면 연결 주소를 확인해 주세요.');
      }
      if (!result.ok) throw new ApiError(result.error.code, result.error.message);
      return result.data;
    },
  };
}
