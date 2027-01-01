import { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { C, FONT_HEAD, RADIUS } from '../../theme';
import { fetchMarketRates, refreshMarketRates } from '../../lib/api/market';
import { keys } from '../../lib/query';
import { formatTimestamp } from '../../lib/market/format';
import { MarketOverview } from './MarketOverview';
import { MarketConverter } from './MarketConverter';

const ICON = 1.5;

export function MarketRatesSection({ hidden }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: keys.marketRates,
    queryFn: fetchMarketRates,
    refetchInterval: () => (document.hidden ? false : 60_000),
    refetchIntervalInBackground: false,
    staleTime: 45_000,
  });

  const refresh = useMutation({
    mutationFn: refreshMarketRates,
    onMutate: () => {
      queryClient.setQueryData(keys.marketRates, (prev) => (
        prev ? { ...prev, statusLabel: 'جاري التحديث' } : prev
      ));
    },
    onSuccess: (data) => {
      queryClient.setQueryData(keys.marketRates, data);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: keys.marketRates });
    },
  });

  useEffect(() => {
    function onVisibility() {
      if (document.visibilityState === 'visible') {
        queryClient.invalidateQueries({ queryKey: keys.marketRates });
      }
    }
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [queryClient]);

  const data = query.data;
  const loading = query.isLoading || query.isFetching;
  const display = data || { statusLabel: query.isError ? 'تعذر تحديث الأسعار' : 'جاري التحديث' };
  const tz = display?.displayTimezone || 'Asia/Hebron';
  const sourceLine = [display?.fxSourceLabel, display?.goldSourceLabel].filter(Boolean).join(' · ');

  return (
    <section
      className="os-market-section os-surface"
      style={{
        background: C.paper,
        border: `1px solid ${C.border}`,
        borderRadius: RADIUS.lg,
      }}
      aria-labelledby="market-rates-title"
    >
      <header className="os-market-section__head">
        <div className="os-market-section__headline">
          <h2 id="market-rates-title" className="os-market-section__title" style={{ fontFamily: FONT_HEAD }}>
            أسعار الصرف والذهب
          </h2>
          <span className="os-market-section__ref">أسعار مرجعية يومية — ليست تداول لحظي</span>
        </div>

        <div className="os-market-section__toolbar">
          <p className="os-market-section__meta">
            <span className={`os-market-status is-${display?.status || 'error'}`}>
              {display?.statusLabel || '—'}
            </span>
            {sourceLine ? (
              <>
                <span className="os-market-meta-sep">·</span>
                <span className="os-market-section__source">المصدر: {sourceLine}</span>
              </>
            ) : null}
            <span className="os-market-meta-sep">·</span>
            <span>نشر {formatTimestamp(display?.fxPublishedAt, tz)}</span>
            {display?.fxFetchedAt ? (
              <>
                <span className="os-market-meta-sep">·</span>
                <span>جلب {formatTimestamp(display.fxFetchedAt, tz)}</span>
              </>
            ) : null}
          </p>
          <button
            type="button"
            className="os-market-refresh"
            onClick={() => refresh.mutate()}
            disabled={refresh.isPending || loading}
            aria-label="تحديث الأسعار"
          >
            <RefreshCw size={15} strokeWidth={ICON} className={refresh.isPending ? 'is-spinning' : ''} />
            <span>تحديث</span>
          </button>
        </div>
      </header>

      <div className="os-market-section__body">
        <MarketOverview data={display} loading={loading} />
        <MarketConverter snapshot={display} hidden={hidden} />
      </div>
    </section>
  );
}