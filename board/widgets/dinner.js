import { chosenDinner, suggestDinners, urgentUses } from '../../shared/dinner.js';
import { el } from '../../shared/util.js';

export default {
  id: 'dinner',
  title: '오늘 저녁',
  list: 'dinner',
  min: { w: 6, h: 4 },
  render(body, { data, today }) {
    const chosen = chosenDinner(data?.lists.dinner, today);
    const dinner = chosen ?? suggestDinners(data?.lists.fridge ?? [], today, 1)[0];
    if (!dinner) {
      body.append(el('p', { class: 'sub' }, data?.lists.fridge.length ? '지금 재료에 맞는 추천이 없습니다.' : '냉장고에 재료를 넣으면 추천합니다.'));
      return;
    }
    const lines = [
      ['먼저 쓸 재료', chosen ? [] : urgentUses(dinner, data.lists.fridge, today).map((item) => item.name)],
      ['살 것', dinner.missing],
    ].filter(([, names]) => names.length);
    if (!lines.length) lines.push(['있는 재료', dinner.uses]);
    body.append(
      el('p', { class: 'dish' }, el('span', { class: 'oneline' }, dinner.title), el('span', { class: 'right sub' }, chosen ? '정했어요' : '추천')),
      el('p', { class: 'sub clamp two' }, lines.map(([label, names]) => `${label}: ${names.join(', ')}`).join(' / ')),
    );
  },
};
