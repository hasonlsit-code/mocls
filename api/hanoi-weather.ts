import type { HanoiAir, HanoiReport, HanoiWeather } from '../src/types/bulletin.js';

const location = 'latitude=21.0285&longitude=105.8542&timezone=Asia%2FSaigon&timeformat=unixtime';
const weatherUrl = `https://api.open-meteo.com/v1/forecast?${location}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover,weather_code,is_day`;
const airUrl = `https://air-quality-api.open-meteo.com/v1/air-quality?${location}&domains=cams_global&current=us_aqi,pm2_5,pm10`;

function numeric(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

async function current(url: string): Promise<Record<string, unknown>> {
  const response = await fetch(url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error('Open-Meteo request failed');
  const result = await response.json();
  if (!result.current || !numeric(result.current.time)) throw new Error('Missing current model data');
  return result.current;
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    const [weather, air] = await Promise.allSettled([current(weatherUrl), current(airUrl)]);
    const conditions = weather.status === 'fulfilled' ? weather.value : null;
    const particles = air.status === 'fulfilled' ? air.value : null;
    const weatherReport: HanoiWeather | null = conditions && {
      time: Number(conditions.time) * 1000,
      temperature: numeric(conditions.temperature_2m), feelsLike: numeric(conditions.apparent_temperature),
      humidity: numeric(conditions.relative_humidity_2m), wind: numeric(conditions.wind_speed_10m),
      windDirection: numeric(conditions.wind_direction_10m), windGust: numeric(conditions.wind_gusts_10m),
      precipitation: numeric(conditions.precipitation), cloudCover: numeric(conditions.cloud_cover),
      code: numeric(conditions.weather_code), isDay: conditions.is_day === 1,
    };
    const airReport: HanoiAir | null = particles && {
      time: Number(particles.time) * 1000,
      aqi: numeric(particles.us_aqi), pm25: numeric(particles.pm2_5), pm10: numeric(particles.pm10),
    };
    if (!weatherReport && !airReport) {
      return Response.json({ error: 'Chưa tải được thời tiết và chất lượng không khí.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
    const report: HanoiReport = { weather: weatherReport, air: airReport };
    return Response.json(report, { headers: { 'Cache-Control': weatherReport && airReport ? 'public, max-age=60, s-maxage=600, stale-while-revalidate=900' : 'public, max-age=0, s-maxage=30' } });
  },
};
