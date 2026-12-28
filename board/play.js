// 아이가 누른 상태. 이 기기에만 두고 서버로 보내지 않는다. 체크, 스티커, 공룡은 날이 바뀌면 비고, 타이머는 이어진다.
const keyOf = (mode) => `homeboard.kids.${mode}`;

export function createPlay(mode) {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(keyOf(mode))) ?? {};
  } catch { /* 망가진 기록은 없는 것으로 본다. */ }

  const write = (next) => {
    saved = next;
    try {
      localStorage.setItem(keyOf(mode), JSON.stringify(saved));
    } catch (error) {
      console.warn('누른 상태를 저장하지 못함', error);
    }
  };
  const on = (today) => (saved.day === today ? saved : { day: today, timer: saved.timer });
  const keep = (today, patch) => write({ ...on(today), ...patch });
  const doneOn = (today) => (Array.isArray(on(today).done) ? on(today).done : []);

  return {
    isDone: (id, today) => doneOn(today).includes(id),
    toggleDone(id, today) {
      const done = doneOn(today);
      keep(today, { done: done.includes(id) ? done.filter((other) => other !== id) : [...done, id] });
    },
    isStuck: (today) => on(today).stuck === true,
    stick: (today) => keep(today, { stuck: true }),
    // 부모가 오늘만 바꾼 공룡과, 이름을 보였는지
    dino: (today) => on(today).dino,
    pickDino: (dino, today) => keep(today, { dino, named: false }),
    isNamed: (today) => on(today).named === true,
    toggleNamed: (today) => keep(today, { named: !on(today).named }),
    get timer() { return Number.isFinite(saved.timer?.start) && saved.timer.minutes > 0 ? saved.timer : null; },
    set timer(timer) { write({ ...saved, timer }); },
  };
}
