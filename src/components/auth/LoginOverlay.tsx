import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CalendarDays, FastForward, MapPin, UserRound, Wind } from 'lucide-react';
import { APP_BRAND, UI_STRINGS } from '../../config/constants';
import { useBulletinReport } from '../../hooks/useBulletinReport';
import { isSupabaseConfigured } from '../../services/supabaseClient';
import { useAuthStore } from '../../stores/useAuthStore';
import { useUIStore } from '../../stores/useUIStore';
import { normalizeBirthDate } from '../../utils/birthDate';
import { windDirection } from '../../utils/weather';
import './welcome.css';

const Landscape = lazy(() => import('./WelcomeLandscape'));
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 });

export function EntryLoading({ message }: { message: string }) {
  return (
    <div className="entry-loading" role="status">
      <div className="entry-loading-mark"><img src="/campfire-logo.png" alt="" width={70} height={70} /></div>
      <p>{message}</p>
      <div className="entry-loading-track" aria-hidden="true"><i /></div>
    </div>
  );
}

function WelcomeWeather() {
  const { result, error } = useBulletinReport('weather');
  const weather = result?.weather;
  if (error || !weather || Date.now() - weather.time > 90 * 60_000 || weather.temperature == null) return null;
  const direction = windDirection(weather.windDirection);
  return <div className="entry-weather">
    <span><MapPin aria-hidden="true" size={14} /> Hà Nội</span>
    <strong>{number.format(weather.temperature)}°C</strong>
    {weather.wind != null && (
      <span><Wind aria-hidden="true" size={15} />{direction && `${direction} · `}{number.format(weather.wind)} km/h</span>
    )}
  </div>;
}

function EntryForm() {
  const login = useAuthStore((s) => s.login);
  const loginError = useAuthStore((s) => s.loginError);
  const isSubmitting = useAuthStore((s) => s.isSubmitting);
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [dateError, setDateError] = useState(false);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || !fullName.trim()) return;
    const date = normalizeBirthDate(birthDate);
    if (birthDate.trim() && !date) {
      setDateError(true);
      return;
    }
    void login(fullName, date ?? '');
  }

  return <div className="entry-form-inner">
    <div className="entry-form-heading">
      <h2>Chào mừng trở về</h2>
      <p>Nhập thông tin của bạn để vào bình nguyên.</p>
    </div>
    <form onSubmit={handleSubmit} aria-busy={isSubmitting}>
      <label htmlFor="member-fullname-input">Họ và tên</label>
      <div className="entry-field">
        <UserRound size={17} aria-hidden="true" />
        <input id="member-fullname-input" name="fullName" type="text" autoComplete="name" autoCapitalize="words"
          spellCheck={false} maxLength={80} value={fullName} placeholder="Nhập họ và tên có dấu" required
          readOnly={isSubmitting} onChange={(event) => setFullName(event.target.value)} />
      </div>
      <label htmlFor="member-birthdate-input">Ngày sinh</label>
      <div className="entry-field">
        <CalendarDays size={17} aria-hidden="true" />
        <input id="member-birthdate-input" name="birthDate" type="text" autoComplete="off" inputMode="numeric"
          maxLength={10} value={birthDate} placeholder="dd/mm/yyyy" aria-invalid={dateError}
          aria-describedby="entry-birthdate-hint" readOnly={isSubmitting} onChange={(event) => {
            const raw = event.target.value;
            const digits = raw.replace(/\D/g, '').slice(0, 8);
            const appendedDigit = raw.length === birthDate.length + 1 &&
              (/^\d+$/.test(raw) || /^\d{2}\/\d{3}$/.test(raw));
            setBirthDate(appendedDigit
              ? [digits.slice(0, 2), digits.slice(2, 4), digits.slice(4)].filter(Boolean).join('/')
              : raw);
            setDateError(false);
          }} />
      </div>
      <p id="entry-birthdate-hint" className="entry-hint">Bạn được miễn ngày sinh có thể để trống.</p>
      {(dateError || loginError) && <p role="alert" className="entry-error">
        {dateError ? 'Ngày sinh chưa hợp lệ. Bạn nhập theo mẫu dd/mm/yyyy nhé.' : loginError}
      </p>}
      <button className="entry-submit" type="submit" disabled={isSubmitting || !fullName.trim()}>
        <span>{isSubmitting ? 'Đang kiểm tra…' : UI_STRINGS.loginSubmit}</span>
        {isSubmitting ? <span className="entry-spinner" aria-hidden="true" /> : <ArrowRight size={18} aria-hidden="true" />}
      </button>
    </form>
    {!isSupabaseConfigured && <p className="entry-demo">Bản demo cục bộ</p>}
  </div>;
}

export function LoginOverlay({ webgl }: { webgl: boolean }) {
  const phase = useAuthStore((s) => s.phase);
  const completeEntrance = useAuthStore((s) => s.completeEntrance);
  const skipEntrance = useAuthStore((s) => s.skipEntrance);
  const reduced = useUIStore((s) => s.reducedMotion);
  useEffect(() => {
    if (phase === 'entering' && !webgl) completeEntrance();
  }, [phase, webgl, completeEntrance]);

  if (phase === 'ready') return null;
  if (phase === 'checking') return <EntryLoading message="Đang nhóm lửa…" />;
  if (phase === 'entering') return <button type="button" onClick={skipEntrance} className="entry-skip hearth-pill">
    <FastForward size={16} aria-hidden="true" /> Bỏ qua hoạt cảnh
  </button>;

  return (
    <section className="entry-screen" aria-labelledby="entry-title">
      <div className="entry-view">
        {webgl && <div className="entry-landscape" aria-hidden="true"><Suspense fallback={null}>
          <Landscape reduced={reduced} />
        </Suspense></div>}
        <div className="entry-view-content">
          <img className="entry-brand-mark" src="/campfire-logo.png" alt="" width={65} height={65} />
          <div className="entry-copy">
            <h1 id="entry-title">Bình Nguyên<br />Bán Muối</h1>
            <p>{APP_BRAND.tagline}</p>
          </div>
          <WelcomeWeather />
        </div>
      </div>
      <div className="entry-form-pane"><EntryForm /></div>
    </section>
  );
}
