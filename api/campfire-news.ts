import { XMLParser } from 'fast-xml-parser';
import type { NewsArticle, NewsReport } from '../src/types/bulletin.js';

const feeds = [
  { name: 'VnExpress', url: 'https://vnexpress.net/rss/thoi-su.rss', articleHost: 'vnexpress.net', imageHost: 'vnecdn.net' },
  { name: 'VietNamNet', url: 'https://vietnamnet.vn/thoi-su.rss', articleHost: 'vietnamnet.vn', imageHost: 'vnncdn.net' },
];
const parser = new XMLParser({ ignoreAttributes: false, processEntities: false, parseTagValue: false });
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…' };

function clean(value: unknown) {
  if (typeof value !== 'string') return '';
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (_, code: string) => {
    if (code.startsWith('#')) {
      const hex = code[1]?.toLowerCase() === 'x';
      const point = Number.parseInt(code.slice(hex ? 2 : 1), hex ? 16 : 10);
      return point > 31 && point <= 0x10ffff && !(point >= 0xd800 && point <= 0xdfff) ? String.fromCodePoint(point) : '';
    }
    return Object.hasOwn(entities, code) ? entities[code] : '';
  }).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function excerpt(value: unknown) {
  const words = clean(value).split(' ');
  return words.length > 23 ? `${words.slice(0, 23).join(' ')}…` : words.join(' ');
}

function sourceUrl(raw: unknown, domain: string) {
  if (typeof raw !== 'string') return null;
  try {
    const url = new URL(raw.replaceAll('&amp;', '&').trim());
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    return url.hostname === domain || url.hostname.endsWith(`.${domain}`) ? url.href : null;
  } catch { return null; }
}

async function readFeed(feed: typeof feeds[number]): Promise<NewsArticle[]> {
  const response = await fetch(feed.url, { signal: AbortSignal.timeout(7000) });
  if (!response.ok) throw new Error('RSS request failed');
  const text = await response.text();
  if (text.length > 2_500_000 || /<!DOCTYPE/i.test(text)) throw new Error('Unexpected feed format');
  const items = parser.parse(text).rss?.channel?.item;
  const entries = Array.isArray(items) ? items : items ? [items] : [];
  return entries.slice(0, 30).flatMap((item): NewsArticle[] => {
    const title = clean(item.title).slice(0, 240);
    const url = sourceUrl(item.link, feed.articleHost);
    const publishedAt = Date.parse(item.pubDate);
    if (!title || !url || !Number.isFinite(publishedAt)) return [];
    const html = typeof item.description === 'string' ? item.description : '';
    const inlineImage = html.match(/<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)["']/i)?.[1];
    const imageUrl = item.enclosure?.['@_url'] || item['media:content']?.['@_url'] || inlineImage;
    const image = sourceUrl(imageUrl, feed.imageHost) ?? sourceUrl(imageUrl, feed.articleHost);
    return [{ title, url, publishedAt, image, source: feed.name, summary: excerpt(item.description) }];
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { Allow: 'GET' } });
    const results = await Promise.allSettled(feeds.map(readFeed));
    const sources = feeds.filter((_, index) => results[index].status === 'fulfilled' && results[index].value.length > 0).map((feed) => feed.name);
    const sorted = results.flatMap((result) => result.status === 'fulfilled' ? result.value : []).sort((a, b) => b.publishedAt - a.publishedAt);
    const known = new Set<string>();
    const articles = sorted.filter((item) => {
      if (known.has(item.url)) return false;
      known.add(item.url);
      return true;
    }).slice(0, 18);
    if (!articles.length) return Response.json({ error: 'Chưa tải được tin thời sự.' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    const report: NewsReport = { articles, sources, retrievedAt: Date.now() };
    return Response.json(report, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=900' } });
  },
};
