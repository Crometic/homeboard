// 위젯 추가: 파일을 만들고 여기에 등록한 뒤 layout.js에 자리를 준다.
// 위젯 모양: { id, title, name?, list?, min: {w, h}, render(body, ctx) }. title이 비었으면 편집 화면에는 name을 쓴다.
// list를 적으면 위젯을 눌렀을 때 그 목록 전체(저녁은 메뉴 고르기)가 열린다.
// hold: true면 짧게 눌러서는 열리지 않고 1초 눌러야 열린다(아이가 만지는 화면).
// ctx: { data: {lists, events, news} | null, weather: object | null, photo: {node, count}, now: Date, today: 'YYYY-MM-DD', toggleShopping(item), moveShopping(items), editItem(list, item), addPhotos(), redraw(), clock(), play(아이가 누른 상태, play.js), togglePacked(item), startTimer(분), stopTimer() }
import clock from './clock.js';
import weather from './weather.js';
import events from './events.js';
import memo from './memo.js';
import fridge from './fridge.js';
import shopping from './shopping.js';
import dinner from './dinner.js';
import news from './news.js';
import art from './art.js';
import music from './music.js';
import player from './player.js';
import photo from './photo.js';
import kidEvents from './kid-events.js';
import supplies from './supplies.js';
import steps from './steps.js';
import timer from './timer.js';
import trip from './trip.js';
import dino from './dino.js';

export const WIDGETS = [clock, weather, events, memo, fridge, shopping, dinner, news, art, music, player, photo, kidEvents, supplies, steps, timer, trip, dino];
