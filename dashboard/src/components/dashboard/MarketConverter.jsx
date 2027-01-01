import { useMemo, useState } from 'react';
import { ArrowLeftRight, Copy } from 'lucide-react';
import {
  KARAT_OPTS,
  convertFiat,
  convertGoldWeightToMoney,
  convertGramsToTroyOz,
  convertMoneyToGoldGrams,
  convertTroyOzToGrams,
} from '../../lib/market/convert';
import { currencyLabel, formatMoney, formatRate, formatTimestamp } from '../../lib/market/format';
import { showToast } from '../../lib/toast';

const DEFAULT_FIAT = ['USD', 'ILS', 'EUR', 'JOD'];
const MODES = ['fiat', 'gold'];

export function MarketConverter({ snapshot, hidden }) {
  const ilsPerUnit = snapshot?.ilsPerUnit || {};
  const gold = snapshot?.gold;
  const tz = snapshot?.displayTimezone || 'Asia/Hebron';
  const unavailableLabel = snapshot?.unavailableLabel || 'السعر غير متاح حاليا';
  const fiatCodes = (snapshot?.converterCurrencies?.length
    ? snapshot.converterCurrencies
    : DEFAULT_FIAT).filter((code) => code !== 'GBP');

  const [amount, setAmount] = useState('100');
  const [from, setFrom] = useState('USD');
  const [to, setTo] = useState('ILS');
  const [mode, setMode] = useState('fiat');
  const [karat, setKarat] = useState(24);
  const [goldUnit, setGoldUnit] = useState('gram');
  const [goldCurrency, setGoldCurrency] = useState('USD');

  const fiatResult = useMemo(() => {
    if (mode !== 'fiat') return null;
    return convertFiat(amount, from, to, ilsPerUnit);
  }, [amount, from, to, ilsPerUnit, mode]);

  const goldResult = useMemo(() => {
    if (mode !== 'gold' || !gold) return null;
    const value = Number(amount);
    if (!Number.isFinite(value)) return null;
    if (goldUnit === 'gram') {
      return convertGoldWeightToMoney(value, goldCurrency, gold, karat, ilsPerUnit);
    }
    if (goldUnit === 'oz') {
      const grams = convertTroyOzToGrams(value);
      return grams === null ? null : convertGoldWeightToMoney(grams, goldCurrency, gold, karat, ilsPerUnit);
    }
    return convertMoneyToGoldGrams(value, goldCurrency, gold, karat, ilsPerUnit);
  }, [amount, gold, goldCurrency, goldUnit, ilsPerUnit, karat, mode]);

  const goldResultLabel = useMemo(() => {
    if (mode !== 'gold') return '—';
    if (!gold) return unavailableLabel;
    if (goldResult === null) return unavailableLabel;
    if (goldUnit === 'money') {
      const grams = goldResult;
      const oz = convertGramsToTroyOz(grams);
      return `${grams.toLocaleString('en-US', { maximumFractionDigits: 4 })} غرام${oz ? ` (${oz.toLocaleString('en-US', { maximumFractionDigits: 4 })} oz)` : ''}`;
    }
    return formatMoney(goldResult, goldCurrency, hidden);
  }, [gold, goldCurrency, goldResult, goldUnit, hidden, mode, unavailableLabel]);

  const resultText = mode === 'fiat' ? formatMoney(fiatResult, to, hidden) : goldResultLabel;
  const resultCode = mode === 'fiat' ? to : goldCurrency;

  function swapCurrencies() {
    setFrom(to);
    setTo(from);
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(resultText);
      showToast('تم نسخ النتيجة', 'ok');
    } catch {
      showToast('تعذر النسخ', 'error');
    }
  }

  return (
    <div className="os-market-converter">
      <div className="os-market-converter__mode" role="tablist" aria-label="نوع التحويل">
        {MODES.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={mode === item}
            className={mode === item ? 'is-active' : ''}
            onClick={() => setMode(item)}
          >
            {item === 'fiat' ? 'عملات' : 'ذهب'}
          </button>
        ))}
      </div>

      <div className="os-market-converter__strip">
        <label className="os-market-converter__cell os-market-converter__cell--amount">
          <span className="os-market-converter__label">المبلغ</span>
          <input
            className="os-market-input os-num"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            inputMode="decimal"
            aria-label="المبلغ"
          />
        </label>

        {mode === 'fiat' ? (
          <>
            <label className="os-market-converter__cell">
              <span className="os-market-converter__label">من</span>
              <select className="os-market-select" value={from} onChange={(e) => setFrom(e.target.value)}>
                {fiatCodes.map((code) => (
                  <option key={code} value={code}>
                    {currencyLabel(code)} ({code})
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="os-market-swap"
              onClick={swapCurrencies}
              aria-label="تبديل العملات"
            >
              <ArrowLeftRight size={16} />
            </button>

            <label className="os-market-converter__cell">
              <span className="os-market-converter__label">إلى</span>
              <select className="os-market-select" value={to} onChange={(e) => setTo(e.target.value)}>
                {fiatCodes.map((code) => (
                  <option key={code} value={code}>
                    {currencyLabel(code)} ({code})
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : (
          <div className="os-market-converter__gold-controls">
            <label className="os-market-converter__cell">
              <span className="os-market-converter__label">وحدة</span>
              <select className="os-market-select" value={goldUnit} onChange={(e) => setGoldUnit(e.target.value)}>
                <option value="gram">غرام</option>
                <option value="oz">أونصة تروية</option>
                <option value="money">مبلغ نقدي</option>
              </select>
            </label>
            <label className="os-market-converter__cell">
              <span className="os-market-converter__label">عملة</span>
              <select
                className="os-market-select"
                value={goldCurrency}
                onChange={(e) => setGoldCurrency(e.target.value)}
              >
                {['USD', 'ILS', 'EUR', 'JOD'].map((code) => (
                  <option key={code} value={code}>
                    {currencyLabel(code)}
                  </option>
                ))}
              </select>
            </label>
            <label className="os-market-converter__cell">
              <span className="os-market-converter__label">عيار</span>
              <select className="os-market-select" value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
                {KARAT_OPTS.map((k) => (
                  <option key={k} value={k}>
                    {k}K
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}

        <div className="os-market-converter__result os-num">
          <span className="os-market-converter__label">النتيجة</span>
          <p className="os-market-converter__result-value">
            <strong>{resultText}</strong>
            {mode === 'fiat' && resultText !== '—' ? (
              <span className="os-market-converter__result-code">{resultCode}</span>
            ) : null}
          </p>
        </div>

        <button type="button" className="os-market-copy" onClick={copyResult} aria-label="نسخ النتيجة">
          <Copy size={15} />
        </button>
      </div>

      {mode === 'gold' ? (
        <div className="os-market-gold-panel">
          {gold ? (
            <>
              <div className="os-market-gold-panel__grid">
                <span>
                  أونصة USD: <strong className="os-num">{formatRate(gold.xauUsdPerOz, 2)}</strong>
                </span>
                {gold.xauIlsPerOz ? (
                  <span>
                    أونصة ILS: <strong className="os-num">{formatRate(gold.xauIlsPerOz, 2)}</strong>
                  </span>
                ) : null}
                <span>
                  غرام 24K USD: <strong className="os-num">{formatRate(gold.usdPerGram24k, 2)}</strong>
                </span>
                {gold.ilsPerGram24k ? (
                  <span>
                    غرام 24K ILS: <strong className="os-num">{formatRate(gold.ilsPerGram24k, 2)}</strong>
                  </span>
                ) : null}
              </div>
              {snapshot?.goldPublishedAt ? (
                <p className="os-market-gold-panel__meta">
                  نشر الذهب: {formatTimestamp(snapshot.goldPublishedAt, tz)}
                  {snapshot.goldSourceLabel ? ` · ${snapshot.goldSourceLabel}` : ''}
                </p>
              ) : null}
              {snapshot?.goldDisclaimerAr ? (
                <p className="os-market-gold-panel__disclaimer">{snapshot.goldDisclaimerAr}</p>
              ) : null}
            </>
          ) : (
            <p className="os-market-empty">{unavailableLabel}</p>
          )}
        </div>
      ) : null}
    </div>
  );
}