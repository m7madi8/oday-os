import { useEffect, useMemo, useState } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import { MagneticButton } from '../../components/download/MagneticButton';
import { useStaggerReveal } from '../../hooks/useStaggerReveal';
import { PRODUCTION_CANONICAL_UI_URL } from '../../lib/canonicalUrls';
import { isStandaloneDisplay } from '../../lib/pwa/displayMode';
import { fetchReleaseManifest } from '../../lib/releases/fetchReleases';
import { detectVisitorPlatform, orderedPlatforms } from '../../lib/releases/detectPlatform';
import { formatFileSize } from '../../lib/releases/format';
import { FONT_BODY, FONT_HEAD } from '../../theme';
import { IosInstallGuide } from './IosInstallGuide';
import './DownloadCenter.css';

const LOGIN_PREVIEW_DESKTOP = '/download/login-preview?frame=desktop';
const LOGIN_PREVIEW_MOBILE = '/download/login-preview?frame=mobile';
const FALLBACK_DESKTOP = '/download/login-desktop.png';
const FALLBACK_MOBILE = '/download/login-mobile.png';

function platformLabel(id) {
  if (id === 'windows') return 'Windows';
  if (id === 'android') return 'Android';
  if (id === 'ios') return 'iPhone و iPad';
  return 'الويب';
}

function isIosSafari(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false;
  const ua = nav.userAgent || '';
  if (/CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua)) return false;
  return /Safari/i.test(ua) && !/Chromium|Chrome|Android/i.test(ua);
}

/**
 * @param {{
 *   id: 'windows' | 'android' | 'ios' | 'web',
 *   manifest: import('../../../shared/releases/types.js').ReleaseManifest | null,
 *   loading: boolean,
 *   error: string,
 *   recommended: boolean,
 * }} props
 */
function PlatformCard({ id, manifest, loading, error, recommended }) {
  const windows = manifest?.platforms?.windows;
  const android = manifest?.platforms?.android;
  const web = manifest?.platforms?.web;
  const standalone = isStandaloneDisplay();
  const [guideOpen, setGuideOpen] = useState(id === 'ios' && recommended && !standalone);

  let title = platformLabel(id);
  let meta = [];
  let href = null;
  let actionLabel = '';
  let unavailable = false;
  let unavailableReason = '';
  let onAction = null;

  if (id === 'windows') {
    if (windows) {
      meta = [
        `الإصدار ${windows.version}`,
        formatFileSize(windows.sizeBytes),
        windows.architecture,
      ];
      href = windows.downloadUrl;
      actionLabel = 'تنزيل المثبّت';
    } else if (!loading) {
      unavailable = true;
      unavailableReason = 'لا يتوفر مثبّت Windows في الإصدارات المنشورة حاليًا.';
    }
  } else if (id === 'android') {
    if (android) {
      meta = [`الإصدار ${android.version}`, formatFileSize(android.sizeBytes)];
      href = android.downloadUrl;
      actionLabel = 'تنزيل APK';
    } else if (!loading) {
      unavailable = true;
      unavailableReason =
        'سيظهر رابط التثبيت تلقائيًا عند نشر ملف APK موثّق على GitHub Releases.';
    }
  } else if (id === 'ios') {
    meta = ['الواجهة الرسمية', 'يتحدّث تلقائيًا'];
    if (standalone) {
      href = '/';
      actionLabel = 'فتح ODAY OS';
    } else {
      actionLabel = 'إضافة إلى الشاشة الرئيسية';
      onAction = () => setGuideOpen(true);
    }
  } else {
    href = web?.url || PRODUCTION_CANONICAL_UI_URL;
    actionLabel = 'فتح التطبيق';
  }

  return (
    <article
      className={`dc-card ${unavailable ? 'dc-card--muted' : ''} ${recommended ? 'dc-card--recommended' : ''}`}
      aria-labelledby={`dc-card-title-${id}`}
    >
      <div className="dc-card__head">
        <h3 id={`dc-card-title-${id}`}>{title}</h3>
        {recommended ? <span className="dc-card__badge">موصى به لجهازك</span> : null}
      </div>

      {loading ? (
        <p className="dc-card__meta dc-skeleton" aria-live="polite">
          جارِ التحقق من الإصدار…
        </p>
      ) : null}

      {!loading && meta.length ? (
        <p className="dc-card__meta">{meta.filter(Boolean).join(' · ')}</p>
      ) : null}

      {!loading && unavailable ? (
        <p className="dc-card__unavailable" role="status">
          {unavailableReason}
        </p>
      ) : null}

      {error && id !== 'web' && id !== 'ios' ? (
        <p className="dc-card__error" role="alert">
          تعذّر تحديث البيانات — جرّب التحديث لاحقًا.
        </p>
      ) : null}

      <div className="dc-card__actions">
        {href && !unavailable ? (
          <MagneticButton
            variant="primary"
            href={href}
            {...(id === 'web'
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : { rel: 'noopener noreferrer' })}
          >
            {actionLabel}
          </MagneticButton>
        ) : onAction && !unavailable ? (
          <MagneticButton variant="primary" onClick={onAction}>
            {actionLabel}
          </MagneticButton>
        ) : loading ? null : (
          <MagneticButton variant="secondary" disabled>
            غير متاح الآن
          </MagneticButton>
        )}
      </div>

      {id === 'ios' && guideOpen ? (
        <IosInstallGuide safariRequired={recommended && !isIosSafari()} />
      ) : null}
    </article>
  );
}

export function DownloadCenter() {
  const { revealed, delayMs } = useStaggerReveal();
  const [manifest, setManifest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const detected = useMemo(() => detectVisitorPlatform(), []);
  const platforms = useMemo(() => orderedPlatforms(detected), [detected]);

  useEffect(() => {
    const html = document.documentElement;
    html.lang = 'ar';
    html.dir = 'rtl';
    html.classList.add('dc-scroll');

    const prevTitle = document.title;
    document.title = 'تحميل ODAY OS';

    return () => {
      html.classList.remove('dc-scroll');
      document.title = prevTitle;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await fetchReleaseManifest();
        if (!cancelled) {
          setManifest(data);
          setError('');
        }
      } catch (err) {
        if (!cancelled) setError(String(err?.message || 'releases_unavailable'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className={`dc ${revealed ? 'is-revealed' : ''}`}
      dir="rtl"
      lang="ar"
      style={{ fontFamily: FONT_BODY, '--dc-stagger': `${delayMs}ms` }}
    >
      <header className="dc-header">
        <div className="dc-header__brand">
          <BrandLogo variant="lockup" onDark decorative className="dc-header__logo" />
        </div>
      </header>

      <main className="dc-main">
        <h1 className="dc-sr-only">تحميل ODAY OS</h1>

        <section className="dc-showcase" aria-label="معاينة شاشة تسجيل الدخول">
          <p className="dc-showcase__caption">تسجيل الدخول — نفس الواجهة على الحاسوب والجوال</p>
          <div className="dc-hero__devices" aria-hidden="true">
            <div className="dc-device-cluster">
              <div className="dc-device dc-device--desktop">
                <div className="dc-device__chrome">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="dc-device__screen dc-device__screen--login-desktop">
                  <iframe
                    src={LOGIN_PREVIEW_DESKTOP}
                    title="معاينة تسجيل الدخول — حاسوب"
                    tabIndex={-1}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                  <picture className="dc-device__fallback">
                    <source media="(min-width: 640px)" srcSet={FALLBACK_DESKTOP} />
                    <img src={FALLBACK_DESKTOP} alt="" loading="lazy" decoding="async" />
                  </picture>
                </div>
              </div>
              <div className="dc-device dc-device--phone">
                <div className="dc-device__screen dc-device__screen--login-mobile">
                  <iframe
                    src={LOGIN_PREVIEW_MOBILE}
                    title="معاينة تسجيل الدخول — جوال"
                    tabIndex={-1}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                  <picture className="dc-device__fallback">
                    <source media="(max-width: 639px)" srcSet={FALLBACK_MOBILE} />
                    <img src={FALLBACK_MOBILE} alt="" loading="lazy" decoding="async" />
                  </picture>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="dc-platforms" aria-labelledby="dc-platforms-title">
          <h2 id="dc-platforms-title" className="dc-section-title" style={{ fontFamily: FONT_HEAD }}>
            المنصات
          </h2>
          <div className="dc-platforms__grid">
            {platforms.map((id) => (
              <PlatformCard
                key={id}
                id={id}
                manifest={manifest}
                loading={loading}
                error={error}
                recommended={id === detected}
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
