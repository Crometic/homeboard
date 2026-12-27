import { el } from '../../shared/util.js';

// 제목만 두 줄. SBS RSS는 개인의 비상업적 이용만 허용하므로 출처를 표시하고 다른 곳에 다시 싣지 않는다.
export default {
  id: 'news',
  title: '',
  name: '뉴스',
  min: { w: 10, h: 2 },
  render(body, { data }) {
    const titles = (data?.news ?? []).slice(0, 2);
    body.append(
      el('span', { class: 'heading' }, titles.length ? 'SBS 뉴스' : '뉴스'),
      titles.length
        ? el('ul', {}, titles.map((title) => el('li', { class: 'oneline' }, title)))
        : el('p', { class: 'sub' }, '뉴스를 아직 불러오지 못했습니다.'),
    );
  },
};
