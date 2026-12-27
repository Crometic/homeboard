// 위젯 추가: 파일을 만들고 여기에 등록한 뒤 layout.js에 자리를 준다.
// 위젯 모양: { id, title, min: {w, h}, render(body, ctx) }
// ctx: { data: {lists, events} | null, weather: object | null, now: Date, today: 'YYYY-MM-DD', toggleShopping(item) }
import clock from './clock.js';
import weather from './weather.js';
import events from './events.js';
import memo from './memo.js';
import fridge from './fridge.js';
import shopping from './shopping.js';

export const WIDGETS = [clock, weather, events, memo, fridge, shopping];
