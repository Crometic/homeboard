import { createDemoAdapter } from './adapter-demo.js';
import { createGasAdapter } from './adapter-gas.js';
import { readConnection } from './connection.js';

// 화면은 이 파일만 부른다. 새 서버 기능은 여기에 한 줄을 더하면 된다.
export function createApi(adapter) {
  return {
    mode: adapter.mode,
    snapshot: (options = {}) => adapter.call('snapshot.get', options),
    add: (list, item) => adapter.call('items.add', { list, item }),
    update: (list, id, patch) => adapter.call('items.update', { list, id, patch }),
    remove: (list, id) => adapter.call('items.remove', { list, id }),
    restore: (list, id) => adapter.call('items.restore', { list, id }),
    addEvent: (event) => adapter.call('events.add', { event }),
    // 반복 일정은 번호가 모두 같아서, 원래 시작 시각으로 그 날짜 것을 찾는다.
    updateEvent: ({ id, start }, event) => adapter.call('events.update', { id, start, event }),
  };
}

// 연결 정보가 없거나 주소에 ?demo=1이 있으면 데모로 동작한다.
export function chooseAdapter(clock) {
  const connection = new URLSearchParams(location.search).has('demo') ? null : readConnection();
  return connection ? createGasAdapter(connection) : createDemoAdapter({ now: clock });
}
