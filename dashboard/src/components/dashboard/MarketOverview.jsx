import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatRate } from '../../lib/market/format';

const ICON = 1.5;

function ChangeBadge({ value }) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return null;
  }
  const n = Number(value);
  const up = n >= 0;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`os-market-change ${up ? 'is-up' : 'is-down'}`}>
      <Icon size={11} strokeWidth={ICON} aria-hidden="true" />
      {`${up ? '+' : ''}${n.toFixed(2)}%`}
    </span>
  );
}

export function MarketOverview({ data, loading }) {
  const quotes = data?.quotes || [];
  const unavailableLabel = data?.unavailableLabel || 'السعر غير متاح حاليا';

  return (
    <div className="os-market-overview">
      {loading && !quotes.length ? (
        <p className="os-market-empty">جاري التحديث…</p>
      ) : null}

      {!loading && !quotes.length ? (
        <p className="os-market-empty">{unavailableLabel}</p>
      ) : null}

      {quotes.length ? (
        <ul className="os-market-quotes">
          {quotes.map((row) => (
            <li key={row.code} className="os-market-quote">
              <div className="os-market-quote__top">
                <span className="os-market-quote__symbol" aria-hidden="true">
                  {row.symbol}
                </span>
                <span className="os-market-quote__code">
                  {row.code}
                  {row.rateUnit ? ` · ${row.rateUnit}` : row.code === 'XAU' ? '' : ' · ILS'}
                </span>
              </div>
              <strong className="os-market-quote__name">{row.nameAr}</strong>
              <div className="os-market-quote__value os-num">
                {row.unavailable || row.displayRate === null || row.displayRate === undefined ? (
                  <span className="os-market-quote__na">{row.unavailableLabel || unavailableLabel}</span>
                ) : (
                  <>
                    <span className="os-market-quote__rate">
                      {row.code === 'XAU' ? formatRate(row.displayRate, 2) : formatRate(row.displayRate)}
                    </span>
                    <ChangeBadge value={row.changePct} />
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}