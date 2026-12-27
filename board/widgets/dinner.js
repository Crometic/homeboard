import { chosenDinner, suggestDinners } from '../../shared/dinner.js';
import { el } from '../../shared/util.js';

export default {
  id: 'dinner',
  title: '오늘 저녁',
  min: { w: 6, h: 4 },
  render(body, { data, today }) {
    const chosen = chosenDinner(data?.lists.dinner, today);
    const dinner = chosen ?? suggestDinners(data?.lists.fridge ?? [], today, 1)[0];
    if (!dinner) {
      body.append(el('p', { class: 'sub' }, '냉장고에 재료를 넣으면 추천합니다.'));
      return;
    }
    body.append(
      el('p', { class: 'dish' }, el('span', { class: 'oneline' }, dinner.title), el('span', { class: 'right sub' }, chosen ? '정했어요' : '추천')),
      el('p', { class: 'sub clamp two' }, dinner.missing.length ? `살 것: ${dinner.missing.join(', ')}` : `있는 재료: ${dinner.uses.join(', ')}`),
    );
  },
};
