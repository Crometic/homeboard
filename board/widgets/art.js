import { el } from '../../shared/util.js';
import { ARTWORKS } from '../content/art.js';
import { nextDaily, pickDaily } from '../daily.js';

// 화면은 1분마다 새로 그리지만 그림은 하루 한 번만 받는다.
let shown = null;

function picture(work) {
  if (shown?.work === work && !shown.failed) return shown.node;
  const node = el('img', { alt: work.title });
  const current = { work, node, failed: false };
  shown = current;
  node.addEventListener('error', () => {
    current.failed = true; // 다음에 그릴 때 다시 받는다.
    node.replaceWith(el('p', { class: 'sub noimage' }, '그림을 불러오지 못했습니다.'));
  });
  node.src = work.image;
  return node;
}

export default {
  id: 'art',
  title: '',
  name: '오늘의 명화',
  min: { w: 7, h: 7 },
  render(body, { today, redraw }) {
    const work = pickDaily('art', ARTWORKS, today);
    body.append(
      el('div', { class: 'picture' }, picture(work)),
      el('p', { class: 'caption' }, el('strong', {}, work.title), el('span', { class: 'sub' }, `${work.artist}, ${work.year}`)),
      el('p', { class: 'credit sub' }, `${work.museum} 소장, CC0`),
      el('button', { type: 'button', class: 'next', onclick: () => { nextDaily('art', ARTWORKS, today, work); redraw(); } }, '다음 그림'),
    );
  },
};
