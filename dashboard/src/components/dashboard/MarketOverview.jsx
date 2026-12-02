import { RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { FONT_HEAD } from '../../theme';
import { formatRate, formatTimestamp } from '../../lib/market/format';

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
      <Icon size={12} strokeWidth={ICON} aria-hidden="true" />
      {`${up ? '+' : ''}${n.toFixed(2)}%`}
    </span>
  );
}

export function MarketOverview({ data, loading, onRefresh, refreshing }) {
  const quotes = data?.quotes || [];
  const tz = data?.displayTimezone || 'Asia/Hebron';
  const unavailableLabel = data?.unavailableLabel || 'السعر غير متاح حاليا';

  return (
    <div className="os-market-overview">
      <header className="os-market-overview__head">
        <div>
          <h3 className="os-market-overview__title" style={{ fontFamily: FONT_HEAD }}>
            نظرة السوق
          </h3>
          <p className="os-market-overview__meta">
            <span className={`os-market-status is-${data?.status || 'error'}`}>{data?.statusLabel || '—'}</span>
            <span className="os-market-meta-sep">·</span>
            <span>نشر المزود: {formatTimestamp(data?.fxPublishedAt, tz)}</span>
            {data?.fxFetchedAt ? (
              <>
                <span className="os-market-meta-sep">·</span>
                <span>آخر جلب: {formatTimestamp(data.fxFetchedAt, tz)}</span>
              </>
            ) : null}
          </p>
          {(data?.fxSourceLabel || data?.goldSourceLabel) ? (
            <p className="os-market-source">
              المصدر: {[data.fxSourceLabel, data.goldSourceLabel].filter(Boolean).join(' · ')}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          className="os-market-refresh"
          onClick={onRefresh}
          disabled={refreshing || loading}
          aria-label="تحديث الأسعار"
        >
          <RefreshCw size={15} strokeWidth={ICON} className={refreshing ? 'is-spinning' : ''} />
          تحديث
        </button>
      </header>

      {loading && !quotes.length ? (
        <p className="os-market-empty">جاري التحديث…</p>
      ) : null}

      {!loading && !quotes.length ? (
        <p className="os-market-empty">{unavailableLabel}</p>
      ) : null}

      <ul className="os-market-quotes">
        {quotes.map((row) => (
          <li key={row.code} className="os-market-quote">
            <div className="os-market-quote__lead">
              <span className="os-market-quote__symbol" aria-hidden="true">{row.symbol}</span>
              <div>
                <strong className="os-market-quote__name">{row.nameAr}</strong>
                <span className="os-market-quote__code">{row.code}{row.rateUnit ? ` · ${row.rateUnit}` : ' / ILS'}</span>
              </div>
            </div>
            <div className="os-market-quote__value os-num">
              {row.unavailable || row.displayRate === null || row.displayRate === undefined
                ? (row.unavailableLabel || unavailableLabel)
                : (
                  <>
                    {row.code === 'XAU'
                      ? formatRate(row.displayRate, 2)
                      : formatRate(row.displayRate)}
                    <ChangeBadge value={row.changePct} />
                  </>
                )}
            </div>
          </li>
        ))}
      </ul>

      {data?.gold ? (
        <div className="os-market-gold-summary">
          <p className="os-market-gold-summary__title">الذهب (تقديري)</p>
          <div className="os-market-gold-summary__grid">
            <span>أونصة USD: <strong className="os-num">{formatRate(data.gold.xauUsdPerOz, 2)}</strong></span>
            {data.gold.xauIlsPerOz ? (
              <span>أونصة ILS: <strong className="os-num">{formatRate(data.gold.xauIlsPerOz, 2)}</strong></span>
            ) : null}
            <span>غرام 24K USD: <strong className="os-num">{formatRate(data.gold.usdPerGram24k, 2)}</strong></span>
            {data.gold.ilsPerGram24k ? (
              <span>غرام 24K ILS: <strong className="os-num">{formatRate(data.gold.ilsPerGram24k, 2)}</strong></span>
            ) : null}
          </div>
          {data.goldPublishedAt ? (
            <p className="os-market-source">نشر الذهب: {formatTimestamp(data.goldPublishedAt, tz)}</p>
          ) : null}
          <p className="os-market-disclaimer">{data.goldDisclaimerAr}</p>
        </div>
      ) : (
        !loading && quotes.length ? (
          <p className="os-market-empty">الذهب: {unavailableLabel}</p>
        ) : null
      )}
    </div>
  );
}
