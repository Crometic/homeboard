const CACHE = 'homeboard-app';

// 와이파이 없이 다시 열어도 화면이 뜨도록 이 페이지가 쓴 파일을 보관한다.
export async function enableOffline() {
  if (!('serviceWorker' in navigator)) return;
  try {
    await navigator.serviceWorker.register('../sw.js');
    const loaded = performance.getEntriesByType('resource').map((entry) => entry.name);
    const files = [location.href, ...loaded].map((name) => name.split(/[?#]/)[0]).filter((name) => name.startsWith(location.origin));
    await (await caches.open(CACHE)).addAll([...new Set(files)]);
  } catch (error) {
    console.warn('오프라인 준비 실패', error);
  }
}
