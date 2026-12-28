import { icon } from '../../shared/icons.js';
import { MAX_NIGHTS, nightsText, nightsToTrip } from '../../shared/kids.js';
import { el } from '../../shared/util.js';

// 장소와 시각은 보이지 않는다. 지난 밤은 저절로 채워지고, 오늘 칸은 아이가 눌러 붙인다.
export default {
  id: 'trip',
  title: '',
  name: '나들이 스티커',
  min: { w: 16, h: 3 },
  render(body, { data, now, today, play, redraw }) {
    const nights = nightsToTrip(data, now);
    if (nights === null) {
      body.append(el('p', { class: 'sub' }, '다음 나들이를 정해 볼까요?'));
      return;
    }
    const current = MAX_NIGHTS - nights;
    const stuck = play.isStuck(today);
    const spot = (index) => (index === current
      ? el('li', {}, el('button', { type: 'button', class: stuck ? 'spot today full' : 'spot today', 'aria-pressed': String(stuck), 'aria-label': '오늘 스티커', onclick: () => { play.stick(today); redraw(); } }, stuck ? icon('star') : '오늘'))
      : el('li', { class: index < current ? 'spot full' : 'spot' }, index < current ? icon('star') : ''));
    body.append(
      el('strong', { class: 'nights' }, nightsText(nights)),
      el('ol', { class: 'spots' }, Array.from({ length: MAX_NIGHTS }, (_, index) => spot(index))),
      el('span', { class: nights ? 'goal' : 'goal now' }, icon('trip')));
  },
};
