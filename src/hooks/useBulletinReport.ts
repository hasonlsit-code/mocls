import { useEffect } from 'react';
import { create } from 'zustand';
import type { BulletinTab, HanoiReport, NewsReport } from '../types/bulletin';

interface Reports { news: NewsReport; weather: HanoiReport }
interface ReportEntry<T> { result: T | null; loading: boolean; error: string; refreshedAt: number }

const endpoints: Record<BulletinTab, string> = { news: '/api/campfire-news', weather: '/api/hanoi-weather' };
const initialEntry = { result: null, loading: true, error: '', refreshedAt: 0 };
const interval = 5 * 60_000;
const useReports = create<{ [K in BulletinTab]: ReportEntry<Reports[K]> }>(() => ({ news: initialEntry, weather: initialEntry }));
const pending = new Set<BulletinTab>();

async function refreshReport<K extends BulletinTab>(section: K, force = false) {
  const previous = useReports.getState()[section];
  if (pending.has(section) || (!force && Date.now() - previous.refreshedAt < interval - 15_000)) return;
  pending.add(section);
  useReports.setState({ [section]: { ...previous, loading: true, error: '' } });
  try {
    const response = await fetch(endpoints[section], { signal: AbortSignal.timeout(12_000) });
    if (!response.ok) throw new Error('Report is unavailable');
    const result = await response.json() as Reports[K];
    useReports.setState({ [section]: { result, refreshedAt: Date.now(), loading: false, error: '' } });
  } catch {
    useReports.setState({ [section]: { ...previous, refreshedAt: Date.now(), loading: false, error: 'Chưa cập nhật được dữ liệu. Bạn thử lại nhé.' } });
  } finally {
    pending.delete(section);
  }
}

export function useBulletinReport<K extends BulletinTab>(section: K, enabled = true) {
  const entry = useReports((state) => state[section]);
  useEffect(() => {
    if (!enabled) return;
    function update() {
      if (!document.hidden) void refreshReport(section);
    }
    update();
    const timer = window.setInterval(update, interval);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [section, enabled]);
  return { ...entry, refresh: () => void refreshReport(section, true) };
}
