import { el } from '../../shared/util.js';

export default {
  id: 'photo',
  title: '',
  name: '가족 사진',
  min: { w: 6, h: 6 },
  render(body, { photo, addPhotos }) {
    if (photo.node) {
      body.append(photo.node);
      return;
    }
    body.append(el('div', { class: 'empty' },
      el('p', {}, '가족 사진을 이 자리에 걸어 보세요.'),
      el('p', { class: 'sub' }, '사진은 이 아이패드에만 저장됩니다.'),
      el('button', { type: 'button', class: 'soft', onclick: addPhotos }, '사진 고르기')));
  },
};
