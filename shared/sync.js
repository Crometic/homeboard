const INTERVAL = 60_000;
const MAX_INTERVAL = 5 * 60_000;

// 주기적으로 load()를 부른다. 연속 실패하면 간격을 늘리고, 성공하거나 화면이 다시 켜지면 되돌린다.
export function startPolling(load, { interval = INTERVAL, maxInterval = MAX_INTERVAL } = {}) {
  let timer;
  let failures = 0;
  let running = null;

  const run = () => {
    running ??= (async () => {
      clearTimeout(timer);
      try {
        await load();
        failures = 0;
      } catch (error) {
        failures += 1;
        console.warn('갱신 실패', error);
      }
      running = null;
      timer = setTimeout(run, Math.min(interval * 2 ** Math.max(0, failures - 1), maxInterval));
    })();
    return running;
  };

  document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
  window.addEventListener('online', run);
  run();
  return run;
}
