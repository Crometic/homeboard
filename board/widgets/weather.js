import { dateLabel, el } from '../../shared/util.js';
import { dustGrade } from '../../shared/weather.js';

const dust = (label, kind, value) => {
  const grade = value === null ? null : dustGrade(kind, value);
  return el('div', { class: 'tile' },
    el('span', { class: 'sub' }, label),
    el('strong', { class: grade?.bad ? 'hot' : '' }, grade?.text ?? '정보 없음'),
    grade ? el('span', { class: 'sub' }, String(Math.round(value))) : null);
};

export default {
  id: 'weather',
  title: '날씨',
  min: { w: 7, h: 6 },
  render(body, { weather, today }) {
    // 오래 끊겨 있었다면 지난 날짜의 예보는 버린다.
    const days = weather?.days.filter((d) => d.date >= today) ?? [];
    if (!days.length) {
      body.append(el('p', { class: 'sub' }, '날씨를 아직 불러오지 못했습니다.'));
      return;
    }
    const forecast = el('ul', { class: 'forecast' }, days.map((d) => el('li', { class: 'row' },
      el('span', { class: 'day' }, d.date === today ? '오늘' : dateLabel(d.date).split(' ').pop()),
      el('span', { class: 'sub' }, d.rain >= 30 ? `${d.sky} ${d.rain}%` : d.sky),
      el('span', { class: 'right' }, `${d.min}° / ${d.max}°`))));
    body.append(
      el('div', { class: 'now' }, el('span', { class: 'temp' }, `${weather.temp}°`), el('span', { class: 'sky' }, weather.sky, el('span', { class: 'sub' }, weather.place))),
      el('div', { class: 'air' }, dust('미세먼지', 'pm10', weather.pm10), dust('초미세먼지', 'pm25', weather.pm25)),
      forecast,
    );
    // 칸이 작으면 먼 날짜의 예보부터 뺀다.
    while (forecast.lastElementChild && forecast.scrollHeight > forecast.clientHeight + 1) forecast.lastElementChild.remove();
  },
};
