import { useEffect, useState } from 'react';
import { BrandLogo } from '../../components/BrandLogo';
import { MagneticButton } from '../../components/download/MagneticButton';
import { useStaggerReveal } from '../../hooks/useStaggerReveal';
import { PRODUCTION_CANONICAL_UI_URL } from '../../lib/canonicalUrls';
import { fetchReleaseManifest } from '../../lib/releases/fetchReleases';
import { formatFileSize } from '../../lib/releases/format';
import { FONT_BODY, FONT_HEAD } from '../../theme';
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
 * @param {{ id: 'windows' | 'android' | 'web', manifest: import('../../../shared/releases/types.js').ReleaseManifest | null, loading: boolean, error: string }} props
 */
function PlatformCard({ id, manifest, loading, error }) {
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
  } else {
    href = web?.url || SHELL_URL;
    actionLabel = 'فتح التطبيق';
  }

  return (
    <article className={`dc-card ${unavailable ? 'dc-card--muted' : ''}`} aria-labelledby={`dc-card-title-${id}`}>
      <div className="dc-card__head">
        <h3 id={`dc-card-title-${id}`}>{title}</h3>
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
            variant="primary"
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

        <section className="dc-showcase" aria-label="معاينة الواجهة">
          <div className="dc-hero__devices" aria-hidden="true">
            <div className="dc-device-cluster">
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
          </div>
        </section>

        <section className="dc-platforms" aria-labelledby="dc-platforms-title">
          <h2 id="dc-platforms-title" className="dc-section-title" style={{ fontFamily: FONT_HEAD }}>
            المنصات
          </h2>
          <div className="dc-platforms__grid">
            <PlatformCard id="windows" manifest={manifest} loading={loading} error={error} />
            <PlatformCard id="android" manifest={manifest} loading={loading} error={error} />
            <PlatformCard id="web" manifest={manifest} loading={loading} error={error} />
          </div>
        </section>
      </main>

      <footer className="dc-footer">
        <p>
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