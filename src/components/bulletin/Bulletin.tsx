import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, CloudSun, Droplets, MapPin, Moon, Newspaper, RefreshCw, Sun, Thermometer, Wind, X } from 'lucide-react';
import type { BulletinTab, NewsArticle } from '../../types/bulletin';
import { useBulletinReport } from '../../hooks/useBulletinReport';
import { windDirection } from '../../utils/weather';
import './bulletin.css';

const localTime = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Saigon', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
const decimals = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

function value(amount: number | null | undefined, unit = '') {
  return amount == null ? '—' : `${decimals.format(amount)}${unit}`;
}

function conditions(code: number | null, isDay: boolean) {
  if (code === 0) return { label: 'Trời quang', Icon: isDay ? Sun : Moon };
  if (code === 1 || code === 2) return { label: 'Có mây', Icon: CloudSun };
  if (code === 3) return { label: 'Nhiều mây', Icon: Cloud };
  if (code === 45 || code === 48) return { label: 'Sương mù', Icon: CloudFog };
  if (code != null && code >= 95) return { label: 'Có dông', Icon: CloudLightning };
  if ((code != null && code >= 71 && code <= 77) || code === 85 || code === 86) return { label: 'Có tuyết', Icon: CloudSnow };
  if (code != null && code >= 51) return { label: 'Có mưa', Icon: CloudRain };
  return { label: 'Chưa có mô tả', Icon: Cloud };
}

const AQI_LEVELS = [
  { until: 50, label: 'Tốt', color: '#a2d4aa' },
  { until: 100, label: 'Trung bình', color: '#f4d682' },
  { until: 150, label: 'Không tốt cho nhóm nhạy cảm', color: '#ffaf70' },
  { until: 200, label: 'Không tốt', color: '#ff9186' },
  { until: 300, label: 'Rất không tốt', color: '#dbabed' },
  { until: Infinity, label: 'Nguy hại', color: '#ffa5bd' },
];

function UpdateLine({ time, refresh, loading, error }: { time?: number; refresh: () => void; loading: boolean; error: string }) {
  return (
    <div className="bulletin-update">
      <span role={error ? 'status' : undefined}>{error || (time ? `Cập nhật ${localTime.format(time)}` : loading ? 'Đang tải dữ liệu…' : '')}</span>
      <button type="button" onClick={refresh} disabled={loading} className="bulletin-refresh"><RefreshCw size={14} aria-hidden="true" /> Làm mới</button>
    </div>
  );
}

function WeatherPage() {
  const { result, error, loading, refresh } = useBulletinReport('weather');
  const weather = result?.weather;
  const air = result?.air;
  const forecast = weather ? conditions(weather.code, weather.isDay) : null;
  const WeatherIcon = forecast?.Icon ?? Cloud;
  const index = air?.aqi == null ? null : Math.round(air.aqi);
  const band = index == null ? null : AQI_LEVELS.find(({ until }) => index <= until);

  return (
    <section className="bulletin-section">
      <UpdateLine time={weather?.time ?? air?.time} refresh={refresh} loading={loading} error={error} />
      <div className="bulletin-weather-grid">
        <article className="bulletin-weather">
          <h3><MapPin size={17} aria-hidden="true" /> Hà Nội</h3>
          <div className="bulletin-weather-now">
            <div><strong>{value(weather?.temperature, '°')}</strong><span>{forecast?.label ?? 'Chưa có dữ liệu thời tiết'}</span></div>
            <WeatherIcon size={62} strokeWidth={1.25} aria-hidden="true" />
          </div>
          <dl className="bulletin-weather-details">
            <div><dt><Thermometer size={15} /> Cảm nhận</dt><dd>{value(weather?.feelsLike, '°C')}</dd></div>
            <div><dt><Droplets size={15} /> Độ ẩm</dt><dd>{value(weather?.humidity, '%')}</dd></div>
            <div><dt><Wind size={15} /> Gió</dt><dd>{[windDirection(weather?.windDirection), value(weather?.wind, ' km/h')].filter(Boolean).join(' · ')}</dd></div>
            <div><dt><Wind size={15} /> Gió giật</dt><dd>{value(weather?.windGust, ' km/h')}</dd></div>
            <div><dt><CloudRain size={15} /> Giáng thủy</dt><dd>{value(weather?.precipitation, ' mm')}</dd></div>
            <div><dt><Cloud size={15} /> Mây che phủ</dt><dd>{value(weather?.cloudCover, '%')}</dd></div>
          </dl>
        </article>
        <article className="bulletin-air" style={band ? { '--air-color': band.color } as CSSProperties : undefined}>
          <h3><Wind size={17} aria-hidden="true" /> Chất lượng không khí</h3>
          <div className="bulletin-air-now">
            <strong>{value(index)}</strong>
            <div><span>US AQI</span><b>{band?.label ?? 'Chưa có dữ liệu AQI'}</b></div>
          </div>
          <dl className="bulletin-particles">
            <div><dt>PM2.5</dt><dd>{value(air?.pm25, ' µg/m³')}</dd></div>
            <div><dt>PM10</dt><dd>{value(air?.pm10, ' µg/m³')}</dd></div>
          </dl>
          <p>{air ? `Mốc dữ liệu không khí ${localTime.format(air.time)}` : 'Đang chờ dữ liệu bụi mịn'}</p>
        </article>
      </div>
      <p className="bulletin-source">Số liệu mô hình tại khu vực Hà Nội, giờ Việt Nam. <a href="https://open-meteo.com/en/docs/air-quality-api" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://atmosphere.copernicus.eu/global-forecast-plots" target="_blank" rel="noreferrer">Copernicus CAMS</a> · <a href="https://www.airnow.gov/aqi/aqi-basics/" target="_blank" rel="noreferrer">Thang US AQI</a></p>
    </section>
  );
}

function StoryPhoto({ article, eager = false }: { article: NewsArticle; eager?: boolean }) {
  const [showImage, setShowImage] = useState(Boolean(article.image));
  return (
    <div className="bulletin-story-photo">
      {showImage && article.image ? <img src={article.image} alt="" loading={eager ? 'eager' : 'lazy'} referrerPolicy="no-referrer" onError={() => setShowImage(false)} /> : <Newspaper aria-hidden="true" strokeWidth={1.3} />}
    </div>
  );
}

function StoryMeta({ article }: { article: NewsArticle }) {
  return <div className="bulletin-story-meta"><strong>{article.source}</strong><time dateTime={new Date(article.publishedAt).toISOString()}>{localTime.format(article.publishedAt)}</time></div>;
}

function Story({ article, open, featured = false }: { article: NewsArticle; open: () => void; featured?: boolean }) {
  return (
    <article className={featured ? 'bulletin-story bulletin-story-featured' : 'bulletin-story'}>
      <button type="button" onClick={open} className="bulletin-story-link">
        <StoryPhoto article={article} eager={featured} />
        <div className="bulletin-story-copy">
          <StoryMeta article={article} />
          <h3>{article.title}</h3>
          {article.summary && <p>{article.summary}</p>}
          {featured && <span className="bulletin-read-label">Đọc bài <ArrowRight size={15} aria-hidden="true" /></span>}
        </div>
      </button>
    </article>
  );
}

function NewsPage({ scroll }: { scroll: RefObject<HTMLDivElement> }) {
  const [source, setSource] = useState('');
  const [selected, setSelected] = useState<NewsArticle | null>(null);
  const listPosition = useRef(0);
  const storyIndex = useRef<number | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const { result, error, loading, refresh } = useBulletinReport('news');
  const articles = result?.articles.filter((article) => !source || source === article.source) ?? [];

  useLayoutEffect(() => {
    if (!scroll.current) return;
    scroll.current.scrollTop = selected ? 0 : listPosition.current;
    if (selected) back.current?.focus({ preventScroll: true });
    else if (storyIndex.current !== null) {
      scroll.current.querySelector<HTMLButtonElement>(`[data-story-index="${storyIndex.current}"] button`)?.focus({ preventScroll: true });
      storyIndex.current = null;
    }
  }, [selected, scroll]);

  function open(article: NewsArticle, index: number) {
    listPosition.current = scroll.current?.scrollTop ?? 0;
    storyIndex.current = index;
    setSelected(article);
  }

  if (selected) {
    const canEmbed = selected.source === 'VietNamNet' && new URL(selected.url).origin === 'https://vietnamnet.vn';
    return (
      <article className="bulletin-section bulletin-reader">
        <div className="bulletin-reader-actions">
          <button type="button" ref={back} onClick={() => setSelected(null)}><ArrowLeft size={17} aria-hidden="true" /> Danh sách tin</button>
          <a href={selected.url} target="_blank" rel="noreferrer">Mở bài gốc <ArrowUpRight size={16} aria-hidden="true" /></a>
        </div>
        <header>
          <StoryMeta article={selected} />
          <h3>{selected.title}</h3>
          {selected.summary && <p>{selected.summary}</p>}
        </header>
        {canEmbed ? (
          <div className="bulletin-reader-frame">
            <iframe title={selected.title} src={selected.url} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" />
          </div>
        ) : (
          <>
            {selected.image && <StoryPhoto key={selected.url} article={selected} eager />}
            <p className="bulletin-source">VnExpress hiển thị toàn văn trên trang của báo.</p>
          </>
        )}
      </article>
    );
  }

  return (
    <section className="bulletin-section">
      <div className="bulletin-news-tools">
        {(result?.sources.length ?? 0) > 1 && (
          <div className="bulletin-filters" role="group" aria-label="Lọc nguồn tin">
            <button type="button" aria-pressed={!source} onClick={() => setSource('')}>Tất cả</button>
            {result?.sources.map((name) => <button key={name} type="button" aria-pressed={source === name} onClick={() => setSource(name)}>{name}</button>)}
          </div>
        )}
        <UpdateLine time={result?.retrievedAt} refresh={refresh} loading={loading} error={error} />
      </div>
      {articles[0] && <div data-story-index={0}><Story key={articles[0].url} article={articles[0]} featured open={() => open(articles[0], 0)} /></div>}
      {articles.length > 1 && <div className="bulletin-story-grid">{articles.slice(1).map((article, index) => <div key={article.url} data-story-index={index + 1}><Story article={article} open={() => open(article, index + 1)} /></div>)}</div>}
      {result && articles.length === 0 && <p className="bulletin-source">Chưa có bài từ nguồn này. <button type="button" onClick={() => setSource('')}>Xem tất cả</button></p>}
      {articles.length > 0 && <p className="bulletin-source">Nguồn RSS của <a href="https://vnexpress.net/rss" target="_blank" rel="noreferrer">VnExpress</a> và <a href="https://vietnamnet.vn/thoi-su.rss" target="_blank" rel="noreferrer">VietNamNet</a>.</p>}
    </section>
  );
}

export function Bulletin({ initialTab, onClose }: { initialTab: BulletinTab; onClose: () => void }) {
  const [tab, setTab] = useState(initialTab);
  const dialog = useRef<HTMLDialogElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog ref={dialog} className="bulletin-dialog" aria-labelledby="bulletin-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <header className="bulletin-header">
        <div className="bulletin-heading"><Newspaper size={25} aria-hidden="true" /><h2 id="bulletin-title">Bản tin</h2></div>
        <button type="button" className="bulletin-close" onClick={onClose} aria-label="Đóng bản tin"><X size={22} /></button>
      </header>
      <nav className="bulletin-tabs" aria-label="Chuyên mục bản tin">
        <button type="button" aria-pressed={tab === 'news'} onClick={() => setTab('news')}><Newspaper size={17} aria-hidden="true" /> Thời sự</button>
        <button type="button" aria-pressed={tab === 'weather'} onClick={() => setTab('weather')}><CloudSun size={17} aria-hidden="true" /> Thời tiết Hà Nội</button>
      </nav>
      <div key={tab} className="bulletin-scroll" ref={scroll} tabIndex={0} role="region" aria-label={tab === 'news' ? 'Nội dung thời sự' : 'Dữ liệu thời tiết Hà Nội'}>
        {tab === 'news' ? <NewsPage scroll={scroll} /> : <WeatherPage />}
      </div>
    </dialog>
  );
}
