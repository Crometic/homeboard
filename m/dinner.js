import { chosenDinner, suggestDinners, toRow, urgentUses } from '../shared/dinner.js';
import { el, newId } from '../shared/util.js';

// 저녁 탭. 제미나이 추천은 오늘 다시 받을 때까지 이 화면에만 남는다.
let aiDinners = null;

// host: { data, today, ai, act(task, done), api, toast, needKey(run), redraw }
export function renderDinner(host) {
  const { data, today, api, act, toast } = host;
  const chosen = chosenDinner(data?.lists.dinner, today);
  const dinners = aiDinners?.day === today ? aiDinners.list : suggestDinners(data?.lists.fridge ?? [], today, 5);
  const wanted = new Set((data?.lists.shopping ?? []).filter((item) => !item.done).map((item) => item.name));

  const choose = (dinner) => {
    const id = newId();
    act(() => api.add('dinner', { id, ...toRow(dinner, today) }), () => toast(`오늘 저녁은 ${dinner.title}입니다.`));
  };
  const buy = (names) => {
    const items = names.filter((name) => !wanted.has(name)).map((name) => ({ id: newId(), name, qty: '', done: false }));
    act(async () => { for (const item of items) await api.add('shopping', item); }, () => toast('장보기에 담았습니다.'));
  };
  const buyButton = ({ missing }) => {
    if (!missing.length) return null;
    const all = missing.every((name) => wanted.has(name));
    return el('button', { type: 'button', disabled: all, onclick: () => buy(missing) }, all ? '장보기에 있음' : '살 것 담기');
  };

  const ask = async (button) => {
    button.disabled = true;
    button.textContent = '메뉴를 고르고 있습니다';
    try {
      const list = await host.ai.dinners(data.lists.fridge, today);
      if (!list.length) throw new Error('추천을 받지 못했습니다. 다시 시도해 주세요.');
      aiDinners = { day: today, list };
    } catch (error) {
      toast(error.message);
    }
    host.redraw();
  };

  const urgentLine = (dinner) => {
    const urgent = urgentUses(dinner, data?.lists.fridge ?? [], today);
    return urgent.length ? el('p', { class: 'hot' }, `먼저 쓸 재료: ${urgent.map(({ name, label }) => `${name}(${label})`).join(', ')}`) : null;
  };

  const card = (dinner) => el('li', { class: 'dinner' },
    el('strong', {}, dinner.title),
    urgentLine(dinner),
    el('p', { class: 'sub' }, [dinner.uses.length ? `있는 재료: ${dinner.uses.join(', ')}` : '', dinner.missing.length ? `살 것: ${dinner.missing.join(', ')}` : ''].filter(Boolean).join(' / ')),
    dinner.how ? el('p', {}, dinner.how) : null,
    el('div', { class: 'buttons' }, el('button', { type: 'button', class: 'soft', onclick: () => choose(dinner) }, '오늘 저녁으로'), buyButton(dinner)));

  return {
    top: el('section', { class: 'card' },
      el('h2', {}, chosen ? chosen.title : '오늘 저녁을 아직 안 정했습니다'),
      el('p', { class: 'sub' }, chosen ? '아이패드에 나오고 있습니다.' : '아래에서 고르면 아이패드에 나옵니다.'),
      chosen ? buyButton(chosen) : null),
    list: [
      dinners.length ? el('ul', {}, dinners.map(card)) : el('p', { class: 'sub' }, data?.lists.fridge.length ? '지금 재료에 맞는 기본 추천이 없습니다. 기한 지난 재료는 쓰지 않습니다.' : '냉장고에 재료를 먼저 넣어 주세요.'),
      data?.lists.fridge.length ? el('button', { type: 'button', class: 'wide', onclick: (event) => { const button = event.currentTarget; host.needKey(() => ask(button)); } }, '제미나이에게 추천받기') : '',
    ],
  };
}
