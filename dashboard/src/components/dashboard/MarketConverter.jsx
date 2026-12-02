import { useMemo, useState } from 'react';
import { ArrowLeftRight, Copy } from 'lucide-react';
import { C, FONT_HEAD, RADIUS } from '../../theme';
import { TextInput } from '../settings/Fields';
import {
  KARAT_OPTS,
  convertFiat,
  convertGoldWeightToMoney,
  convertGramsToTroyOz,
  convertMoneyToGoldGrams,
  convertTroyOzToGrams,
} from '../../lib/market/convert';
import { currencyLabel, formatMoney } from '../../lib/market/format';
import { showToast } from '../../lib/toast';

const DEFAULT_FIAT = ['USD', 'ILS', 'EUR', 'JOD'];
const MODES = ['fiat', 'gold'];

function selectClassName() {
  return 'os-market-select';
}

export function MarketConverter({ snapshot, hidden }) {
  const ilsPerUnit = snapshot?.ilsPerUnit || {};
  const gold = snapshot?.gold;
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
    if (!gold) return 'السعر غير متاح حاليا';
    if (goldResult === null) return 'السعر غير متاح حاليا';
    if (goldUnit === 'money') {
      const grams = goldResult;
      const oz = convertGramsToTroyOz(grams);
      return `${grams.toLocaleString('en-US', { maximumFractionDigits: 4 })} غرام${oz ? ` (${oz.toLocaleString('en-US', { maximumFractionDigits: 4 })} oz)` : ''}`;
    }
    return formatMoney(goldResult, goldCurrency, hidden);
  }, [gold, goldCurrency, goldResult, goldUnit, hidden, mode]);

  function swapCurrencies() {
    setFrom(to);
    setTo(from);
  }

  async function copyResult() {
    const text = mode === 'fiat'
      ? formatMoney(fiatResult, to, hidden)
      : goldResultLabel;
    try {
      await navigator.clipboard.writeText(text);
      showToast('تم نسخ النتيجة', 'ok');
    } catch {
      showToast('تعذر النسخ', 'error');
    }
  }

  return (
    <div className="os-market-converter">
      <h3 className="os-market-converter__title" style={{ fontFamily: FONT_HEAD }}>
        محوّل العملات والذهب
      </h3>

      <div className="os-market-converter__mode">
        {MODES.map((item) => (
          <button
            key={item}
            type="button"
            className={mode === item ? 'is-active' : ''}
            onClick={() => setMode(item)}
          >
            {item === 'fiat' ? 'عملات' : 'ذهب'}
          </button>
        ))}
      </div>

      <label className="os-market-field">
        <span>المبلغ</span>
        <TextInput
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className="tabular-nums"
          inputMode="decimal"
        />
      </label>

      {mode === 'fiat' ? (
        <>
          <label className="os-market-field">
            <span>من</span>
            <select className={selectClassName()} value={from} onChange={(e) => setFrom(e.target.value)}>
              {fiatCodes.map((code) => (
                <option key={code} value={code}>{currencyLabel(code)} ({code})</option>
              ))}
            </select>
          </label>
          <button type="button" className="os-market-swap" onClick={swapCurrencies} aria-label="تبديل العملات">
            <ArrowLeftRight size={16} />
          </button>
          <label className="os-market-field">
            <span>إلى</span>
            <select className={selectClassName()} value={to} onChange={(e) => setTo(e.target.value)}>
              {fiatCodes.map((code) => (
                <option key={code} value={code}>{currencyLabel(code)} ({code})</option>
              ))}
            </select>
          </label>
          <div className="os-market-result os-num" style={{ borderColor: C.border, borderRadius: RADIUS.md }}>
            <span>النتيجة</span>
            <strong>{formatMoney(fiatResult, to, hidden)}</strong>
          </div>
        </>
      ) : (
        <>
          <label className="os-market-field">
            <span>وحدة الذهب</span>
            <select className={selectClassName()} value={goldUnit} onChange={(e) => setGoldUnit(e.target.value)}>
              <option value="gram">غرام</option>
              <option value="oz">أونصة تروية</option>
              <option value="money">مبلغ نقدي</option>
            </select>
          </label>
          <label className="os-market-field">
            <span>عملة التسعير</span>
            <select className={selectClassName()} value={goldCurrency} onChange={(e) => setGoldCurrency(e.target.value)}>
              {['USD', 'ILS', 'EUR', 'JOD'].map((code) => (
                <option key={code} value={code}>{currencyLabel(code)}</option>
              ))}
            </select>
          </label>
          <label className="os-market-field">
            <span>العيار</span>
            <select className={selectClassName()} value={karat} onChange={(e) => setKarat(Number(e.target.value))}>
              {KARAT_OPTS.map((k) => (
                <option key={k} value={k}>{k}K</option>
              ))}
            </select>
          </label>
          <div className="os-market-result os-num" style={{ borderColor: C.border, borderRadius: RADIUS.md }}>
            <span>النتيجة</span>
            <strong>{goldResultLabel}</strong>
          </div>
        </>
      )}

      <button type="button" className="os-market-copy" onClick={copyResult}>
        <Copy size={14} />
        نسخ النتيجة
      </button>
    </div>
  );
}
