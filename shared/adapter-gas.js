import { ApiError } from './util.js';

const TIMEOUT_MS = 30_000;

// Apps Script 웹앱 호출: call(action, payload) -> Promise<data>
export function createGasAdapter({ url, code }) {
  return {
    mode: 'live',
    async call(action, payload = {}) {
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
        // 주소가 틀렸거나 배포 권한이 없으면 구글이 JSON 대신 안내 페이지를 보낸다.
        throw new ApiError('SERVER', '서버 응답을 읽지 못했습니다. 연결 주소를 확인해 주세요.');
      }
      if (!result.ok) throw new ApiError(result.error.code, result.error.message);
      return result.data;
    },
  };
}
