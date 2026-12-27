import { ApiError, addDays, toYmd } from './util.js';

const PLACE = { name: '수원 영통', latitude: 37.25, longitude: 127.07 };
const DAYS = 6;

const SKY = [
  [[0], '맑음'], [[1, 2], '구름 조금'], [[3], '흐림'], [[45, 48], '안개'],
  [[51, 53, 55, 56, 57], '이슬비'], [[61, 63, 65, 66, 67, 80, 81, 82], '비'],
  [[71, 73, 75, 77, 85, 86], '눈'], [[95, 96, 99], '천둥번개'],
];
const skyText = (code) => SKY.find(([codes]) => codes.includes(code))?.[1] ?? '';

// 환경부 등급 구간의 상한값
const LIMITS = { pm10: [30, 80, 150], pm25: [15, 35, 75] };
const GRADES = ['좋음', '보통', '나쁨', '매우 나쁨'];
export function dustGrade(kind, value) {
  const index = LIMITS[kind].findIndex((limit) => value <= limit);
  const level = index === -1 ? 3 : index;
  return { text: GRADES[level], bad: level >= 2 };
}

function sample(now) {
  const today = toYmd(now);
  const rows = [[-5, 4, 0, 0], [-4, 5, 10, 2], [-2, 7, 20, 3], [0, 6, 60, 61], [-3, 3, 30, 71], [-6, 1, 0, 0]];
  return {
    place: PLACE.name, temp: 3, sky: '맑음', pm10: 38, pm25: 17,
    days: rows.map(([min, max, rain, code], i) => ({ date: addDays(today, i), min, max, rain, sky: skyText(code) })),
  };
}

async function getJson(url) {
  let response;
  try {
    response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  } catch {
    throw new ApiError('NETWORK', '날씨를 불러오지 못했습니다.');
  }
  if (!response.ok) throw new ApiError('SERVER', '날씨를 불러오지 못했습니다.');
  return response.json();
}

export async function fetchWeather({ demo, now }) {
  if (demo) return sample(now);
  const place = `latitude=${PLACE.latitude}&longitude=${PLACE.longitude}&timezone=Asia%2FSeoul`;
  const [forecast, air] = await Promise.all([
    getJson(`https://api.open-meteo.com/v1/forecast?${place}&forecast_days=${DAYS}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max`),
    // 미세먼지만 실패하면 날씨는 그대로 보여 준다.
    getJson(`https://air-quality-api.open-meteo.com/v1/air-quality?${place}&current=pm10,pm2_5`).catch(() => null),
  ]);
  const { current, daily } = forecast;
  return {
    place: PLACE.name,
    temp: Math.round(current.temperature_2m),
    sky: skyText(current.weather_code),
    pm10: air?.current?.pm10 ?? null,
    pm25: air?.current?.pm2_5 ?? null,
    days: daily.time.map((date, i) => ({
      date,
      min: Math.round(daily.temperature_2m_min[i]),
      max: Math.round(daily.temperature_2m_max[i]),
      rain: daily.precipitation_probability_max[i],
      sky: skyText(daily.weather_code[i]),
    })),
  };
}
