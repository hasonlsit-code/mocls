export interface HanoiWeather {
  time: number;
  temperature: number | null;
  feelsLike: number | null;
  humidity: number | null;
  wind: number | null;
  windDirection: number | null;
  windGust: number | null;
  precipitation: number | null;
  cloudCover: number | null;
  code: number | null;
  isDay: boolean;
}

export type BulletinTab = 'news' | 'weather';

export interface HanoiAir {
  time: number;
  aqi: number | null;
  pm25: number | null;
  pm10: number | null;
}

export interface HanoiReport {
  weather: HanoiWeather | null;
  air: HanoiAir | null;
}

export interface NewsArticle {
  title: string;
  summary: string;
  url: string;
  image: string | null;
  publishedAt: number;
  source: string;
}

export interface NewsReport {
  articles: NewsArticle[];
  sources: string[];
  retrievedAt: number;
}
