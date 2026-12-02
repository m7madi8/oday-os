import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { C, FONT_HEAD, RADIUS } from '../../theme';
import { fetchMarketRates, refreshMarketRates } from '../../lib/api/market';
import { keys } from '../../lib/query';
import { MarketOverview } from './MarketOverview';
import { MarketConverter } from './MarketConverter';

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
        <h2 id="market-rates-title" className="os-market-section__title" style={{ fontFamily: FONT_HEAD }}>
          أسعار الصرف والذهب
        </h2>
        <p className="os-market-section__sub">
          أسعار مرجعية يومية — ليست أسعار تداول لحظية
        </p>
      </header>

      <div className="os-market-section__grid">
        <MarketOverview
          data={display}
          loading={loading}
          refreshing={refresh.isPending}
          onRefresh={() => refresh.mutate()}
        />
        <MarketConverter snapshot={display} hidden={hidden} />
      </div>
    </section>
  );
}