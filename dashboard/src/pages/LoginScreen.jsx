import { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff, Loader2, ArrowLeft, ArrowRight, Check } from 'lucide-react';
import portrait from '../assets/owner-portrait-desktop.webp';
import { isDesktop } from '../lib/desktop';
import { revealFocusedField } from '../lib/pwa/viewport';
import './LoginScreen.css';

const copy = {
  ar: {
    dir: 'rtl',
    userLabel: 'اسم المستخدم',
    userPlaceholder: 'user@example.com',
    passwordLabel: 'كلمة المرور',
    submit: 'تسجيل الدخول',
    submitting: 'جارٍ التحقق…',
    signedIn: 'تم تسجيل الدخول',
    otpLabel: 'رمز التحقق',
    errorRequired: 'الرجاء إدخال اسم المستخدم وكلمة المرور.',
    errorServer: 'أدخل عنوان خادم Laravel.',
    errorAuth: 'تعذر تسجيل الدخول. تحقق من اسم المستخدم وكلمة المرور.',
    showPassword: 'إظهار كلمة المرور',
    hidePassword: 'إخفاء كلمة المرور',
  },
  en: {
    dir: 'ltr',
    userLabel: 'Username',
    userPlaceholder: 'user@example.com',
    passwordLabel: 'Password',
    submit: 'Sign in',
    submitting: 'Verifying…',
    signedIn: 'Signed in',
    otpLabel: 'Verification code',
    errorRequired: 'Enter your username and password.',
    errorServer: 'Enter the Laravel server address.',
    errorAuth: "Couldn't sign in. Check your username and password.",
    showPassword: 'Show password',
    hidePassword: 'Hide password',
  },
};

function resolveErrorMessage(err, t) {
  if (err?.code === 'SERVER') {
    const detail = String(err?.message || '').trim();
    if (detail && detail !== 'SERVER') return detail;
    return t.errorServer;
  }
  if (err?.message) return err.message;
  return t.errorAuth;
}

export default function LoginScreen({
  onLogin,
  onAuthenticated,
  initialLang = 'ar',
  otp,
  onOtpChange,
  showOtp = false,
  setupSecret = '', recoveryCodes = [], onDismissRecoveryCodes, recoveryAvailable = false, onCredentialChange,
}) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [revealed, setRevealed] = useState(false);

  const lang = initialLang === 'en' ? 'en' : 'ar';
  const t = copy[lang];
  const ArrowIcon = t.dir === 'rtl' ? ArrowLeft : ArrowRight;
  const desktop = isDesktop();
  const otpRef = useRef(null);

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setRevealed(true));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (showOtp) {
      otpRef.current?.focus();
    }
  }, [showOtp]);

  async function handleSubmit(e) {
    e.preventDefault();
    if (status === 'loading' || status === 'success') return;

    if (!username.trim() || !password) {
      setStatus('error');
      setErrorMsg(t.errorRequired);
      return;
    }

    setStatus('loading');
    setErrorMsg('');
    try {
      const payload = await onLogin(username.trim(), password);
      setStatus('success');
      await new Promise((resolve) => setTimeout(resolve, 720));
      await onAuthenticated?.(payload);
    } catch (err) {
      if (err?.code === 'OTP_REQUIRED') {
        setStatus('idle');
        return;
      }
      setStatus('error');
      setErrorMsg(resolveErrorMessage(err, t));
    }
  }

  return (
    <div
      className={`oe ${revealed ? 'is-revealed' : ''} ${desktop ? 'oe--app' : ''}`}
      dir={t.dir}
      lang={lang}
    >
      <div className="oe-grid">
        <div className="oe-visual">
          <img src={portrait} alt="" width={520} height={752} decoding="async" fetchPriority="high" />
          <div className="oe-visual-caption">
            <p className="oe-visual-name">عدي أبو ضحى</p>
          </div>
        </div>

        <div className="oe-panel">
          <div className="oe-panel-inner">
            <div className="oe-top-row">
              <span className="oe-brand">ODAY OS</span>
            </div>

            <form className="oe-form" onSubmit={handleSubmit} noValidate>
              <div className="oe-field">
                <label htmlFor="oe-user">{t.userLabel}</label>
                <div className="oe-input-wrap">
                  <input
                    id="oe-user"
                    type="text"
                    inputMode="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    placeholder={t.userPlaceholder}
                    value={username}
                    onChange={(e) => { setUsername(e.target.value); onCredentialChange?.(); }}
                    onFocus={revealFocusedField}
                    aria-invalid={status === 'error'}
                    required
                  />
                </div>
              </div>

              <div className="oe-field">
                <label htmlFor="oe-password">{t.passwordLabel}</label>
                <div className="oe-input-wrap has-toggle">
                  <input
                    id="oe-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); onCredentialChange?.(); }}
                    onFocus={revealFocusedField}
                    aria-invalid={status === 'error'}
                    required
                  />
                  <button
                    type="button"
                    className="oe-toggle-visibility"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {setupSecret && <div className="oe-field">
                <label>أضف مفتاح ODAY OS إلى تطبيق المصادقة ثم أدخل الرمز</label>
                <code dir="ltr" style={{ overflowWrap: 'anywhere', userSelect: 'all' }}>{setupSecret}</code>
              </div>}
              {recoveryCodes.length > 0 && <div className="oe-field" role="status">
                <label>احفظ رموز الاستعادة الآن في مكان آمن. لن تُعرض مرة أخرى.</label>
                <pre dir="ltr" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{recoveryCodes.join('  ')}</pre>
                <button type="button" onClick={onDismissRecoveryCodes}>حفظت الرموز — متابعة تسجيل الدخول برمز جديد</button>
              </div>}
              {showOtp ? (
                <div className="oe-field">
                  <label htmlFor="oe-otp">{t.otpLabel}</label>
                  <div className="oe-input-wrap">
                    <input
                      ref={otpRef}
                      id="oe-otp"
                      type="text"
                      inputMode="text"
                      autoComplete="one-time-code"
                      placeholder="000000"
                      value={otp}
                      onChange={(e) => onOtpChange?.(e.target.value)}
                      onFocus={revealFocusedField}
                      required
                    />
                  </div>
                </div>
              ) : null}

              <div className={`oe-error ${status === 'error' ? 'is-visible' : ''}`} role="alert" aria-live="polite">
                {status === 'error' ? errorMsg : ''}
              </div>

              <button
                type="submit"
                className={`oe-submit ${status === 'success' ? 'is-success' : ''}`}
                disabled={status === 'loading' || status === 'success' || recoveryCodes.length > 0}
              >
                {status === 'loading' ? (
                  <>
                    <Loader2 className="oe-spinner" size={16} />
                    <span>{t.submitting}</span>
                  </>
                ) : null}
                {status === 'success' ? (
                  <>
                    <Check size={16} />
                    <span>{t.signedIn}</span>
                  </>
                ) : null}
                {status !== 'loading' && status !== 'success' ? (
                  <>
                    <span>{t.submit}</span>
                    <ArrowIcon size={16} />
                  </>
                ) : null}
              </button>
              {recoveryAvailable && <a href="/account-recovery" className="oe-recovery-link" style={{ fontSize: 13, textAlign: 'center', textDecoration: 'underline' }}>استعادة الحساب أو تعيين كلمة المرور</a>}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
