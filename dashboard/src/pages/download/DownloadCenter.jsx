import { useEffect, useMemo, useState } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import { MagneticButton } from '../../components/download/MagneticButton';
import { useStaggerReveal } from '../../hooks/useStaggerReveal';
import { PRODUCTION_CANONICAL_UI_URL } from '../../lib/canonicalUrls';
import { detectVisitorPlatform } from '../../lib/releases/detectPlatform';
import { fetchReleaseManifest } from '../../lib/releases/fetchReleases';
import { formatFileSize } from '../../lib/releases/format';
import { FONT_BODY, FONT_HEAD, FONT_SERIF } from '../../theme';
import './DownloadCenter.css';

const MOBILE_SHOT = '/download/app-mobile.png';

const SHELL_URL =
  import.meta.env.PROD ? PRODUCTION_CANONICAL_UI_URL : 'https://oday-os-two.vercel.app/';

function platformLabel(id) {
  if (id === 'windows') return 'Windows';
  if (id === 'android') return 'Android';
  return 'الويب';
}

/**
 * @param {{ recommended: import('../../lib/releases/detectPlatform').PlatformId, manifest: import('../../../shared/releases/types.js').ReleaseManifest | null, loading: boolean, error: string }} props
 */
function PlatformCard({ id, recommended, manifest, loading, error }) {
  const isRecommended = recommended === id;
  const windows = manifest?.platforms?.windows;
  const android = manifest?.platforms?.android;
  const web = manifest?.platforms?.web;

  let title = platformLabel(id);
  let meta = [];
  let href = null;
  let actionLabel = '';
  let unavailable = false;
  let unavailableReason = '';

  if (id === 'windows') {
    title = 'Windows';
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
    title = 'Android';
    if (android) {
      meta = [`الإصدار ${android.version}`, formatFileSize(android.sizeBytes)];
      href = android.downloadUrl;
      actionLabel = 'تنزيل APK';
    } else if (!loading) {
      unavailable = true;
      unavailableReason =
        'سيظهر رابط التثبيت تلقائيًا عند نشر ملف APK موثّق على GitHub Releases.';
    }
  } else {
    title = 'الويب';
    meta = ['بدون تثبيت', 'يعمل من المتصفح'];
    href = web?.url || SHELL_URL;
    actionLabel = 'فتح التطبيق';
  }

  return (
    <article
      className={`dc-card ${isRecommended ? 'dc-card--recommended' : ''} ${unavailable ? 'dc-card--muted' : ''}`}
      aria-labelledby={`dc-card-title-${id}`}
    >
      <div className="dc-card__head">
        <h3 id={`dc-card-title-${id}`}>{title}</h3>
        {isRecommended ? <span className="dc-card__badge">موصى به لجهازك</span> : null}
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

      {error && id !== 'web' ? (
        <p className="dc-card__error" role="alert">
          تعذّر تحديث البيانات — جرّب التحديث لاحقًا.
        </p>
      ) : null}

      <div className="dc-card__actions">
        {href && !unavailable ? (
          <MagneticButton
            variant={isRecommended ? 'primary' : 'secondary'}
            href={href}
            {...(id === 'web'
              ? { target: '_blank', rel: 'noopener noreferrer' }
              : { rel: 'noopener noreferrer' })}
          >
            {actionLabel}
          </MagneticButton>
        ) : (
          <MagneticButton variant="secondary" disabled>
            غير متاح الآن
          </MagneticButton>
        )}
      </div>
    </article>
  );
}

export function DownloadCenter() {
  const { revealed, delayMs } = useStaggerReveal();
  const recommended = useMemo(() => detectVisitorPlatform(), []);
  const [manifest, setManifest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    const prevTitle = document.title;
    document.title = 'تحميل ODAY OS';
    return () => {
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

  const primaryHref = useMemo(() => {
    if (recommended === 'windows' && manifest?.platforms?.windows?.downloadUrl) {
      return manifest.platforms.windows.downloadUrl;
    }
    if (recommended === 'android' && manifest?.platforms?.android?.downloadUrl) {
      return manifest.platforms.android.downloadUrl;
    }
    return manifest?.platforms?.web?.url || SHELL_URL;
  }, [manifest, recommended]);

  const primaryLabel = useMemo(() => {
    if (recommended === 'windows' && manifest?.platforms?.windows) return 'تنزيل لـ Windows';
    if (recommended === 'android' && manifest?.platforms?.android) return 'تنزيل لـ Android';
    return 'فتح نسخة الويب';
  }, [manifest, recommended]);

  const isPrimaryDownload = recommended !== 'web' && Boolean(primaryHref) && primaryHref.includes('github.com');

  return (
    <div
      className={`dc ${revealed ? 'is-revealed' : ''}`}
      dir="rtl"
      lang="ar"
      style={{ fontFamily: FONT_BODY, '--dc-stagger': `${delayMs}ms` }}
    >
      <header className="dc-header">
        <a href="/" className="dc-header__brand" aria-label="ODAY OS — العودة لتسجيل الدخول">
          <BrandLogo variant="lockup" onDark decorative className="dc-header__logo" />
        </a>
        <nav className="dc-header__nav" aria-label="اختصارات">
          <a href="/">تسجيل الدخول</a>
        </nav>
      </header>

      <main className="dc-main">
        <section className="dc-hero" aria-labelledby="dc-hero-title">
          <div className="dc-hero__copy">
            <p className="dc-eyebrow">ODAY OS · التوزيع الرسمي</p>
            <h1 id="dc-hero-title" className="dc-hero__title" style={{ fontFamily: FONT_HEAD }}>
              نظامك. أينما كنت.
            </h1>
            <p className="dc-hero__lead" style={{ fontFamily: FONT_SERIF }}>
              مساحة عمل واحدة، على جميع أجهزتك.
            </p>

            <div className="dc-hero__actions">
              <MagneticButton
                variant="primary"
                href={!loading ? primaryHref : undefined}
                disabled={loading && !manifest}
                rel="noopener noreferrer"
                {...(!isPrimaryDownload ? { target: '_blank' } : {})}
              >
                {loading ? 'جارِ التحميل…' : primaryLabel}
              </MagneticButton>
              <MagneticButton
                variant="secondary"
                href={manifest?.platforms?.web?.url || SHELL_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                فتح تطبيق الويب
              </MagneticButton>
            </div>

            {manifest?.platforms?.windows && !loading ? (
              <p className="dc-hero__footnote">
                Windows {manifest.platforms.windows.version} ·{' '}
                {formatFileSize(manifest.platforms.windows.sizeBytes)} · HTTPS
                {manifest.source === 'fallback' ? ' · بيانات مخزّنة مؤقتًا' : ''}
              </p>
            ) : null}
          </div>

          <div className="dc-hero__devices" aria-hidden="true">
            <div className="dc-device dc-device--desktop">
              <div className="dc-device__chrome">
                <span />
                <span />
                <span />
              </div>
              <div className="dc-device__screen">
                <iframe
                  src={SHELL_URL}
                  title=""
                  tabIndex={-1}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
                <img src={MOBILE_SHOT} alt="" className="dc-device__fallback" loading="lazy" decoding="async" />
              </div>
            </div>
            <div className="dc-device dc-device--phone">
              <div className="dc-device__screen">
                <iframe
                  src={SHELL_URL}
                  title=""
                  tabIndex={-1}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
                <img src={MOBILE_SHOT} alt="" className="dc-device__fallback" loading="lazy" decoding="async" />
              </div>
            </div>
          </div>
        </section>

        <section className="dc-platforms" aria-labelledby="dc-platforms-title">
          <h2 id="dc-platforms-title" className="dc-section-title" style={{ fontFamily: FONT_HEAD }}>
            اختر منصتك
          </h2>
          <p className="dc-section-lead">
            جميع الخيارات ظاهرة — نُبرز ما يناسب جهازك دون إخفاء الباقي.
          </p>
          <div className="dc-platforms__grid">
            <PlatformCard
              id="windows"
              recommended={recommended}
              manifest={manifest}
              loading={loading}
              error={error}
            />
            <PlatformCard
              id="android"
              recommended={recommended}
              manifest={manifest}
              loading={loading}
              error={error}
            />
            <PlatformCard id="web" recommended={recommended} manifest={manifest} loading={loading} error={error} />
          </div>
        </section>

        <section className="dc-trust" aria-labelledby="dc-trust-title">
          <h2 id="dc-trust-title" className="dc-section-title" style={{ fontFamily: FONT_HEAD }}>
            التثبيت والثقة
          </h2>
          <div className="dc-trust__grid">
            <article>
              <h3>تنزيل آمن</h3>
              <p>ملفات المثبّت تُنزَّل عبر HTTPS مباشرة من GitHub Releases للمستودع العام m7madi8/oday-os.</p>
            </article>
            <article>
              <h3>بيانات المكتب</h3>
              <p>البيانات المركزية للمكتب تبقى على خادم Laravel — التطبيق يتصل بحسابك بعد تسجيل الدخول.</p>
            </article>
            <article>
              <h3>تحديثات الواجهة</h3>
              <p>نسخة الويب وسطح المكتب تستهلك الواجهة المنشورة على Vercel؛ تحديثات سطح المكتب عبر المثبّت الرسمي.</p>
            </article>
            <article>
              <h3>Windows</h3>
              <p>
                شغّل ODAY-OS-Setup.exe واتبع خطوات المعالج. يتطلب Windows 64-bit وحسابًا مصرّحًا على خادم المكتب.
              </p>
            </article>
            <article>
              <h3>Android</h3>
              <p>
                عند توفر APK رسمي، فعّل «التثبيت من هذا المصدر» ثم افتح الملف المنزّل. لا نعرض iOS حتى يتوفر توزيع
                إنتاجي مدعوم.
              </p>
            </article>
            <article>
              <h3>المصادقة</h3>
              <p>جميع المنصات تتطلب اسم مستخدم وكلمة مرور (ورمز تحقق عند تفعيله) كما في شاشة تسجيل الدخول.</p>
            </article>
          </div>
        </section>
      </main>

      <footer className="dc-footer">
        <p>
          <a href="/">العودة لتسجيل الدخول</a>
          <span aria-hidden="true"> · </span>
          <a
            href="https://github.com/m7madi8/oday-os/releases"
            target="_blank"
            rel="noopener noreferrer"
          >
            سجل الإصدارات على GitHub
          </a>
        </p>
      </footer>
    </div>
  );
}