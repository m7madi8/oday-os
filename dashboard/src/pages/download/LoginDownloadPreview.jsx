import { useLayoutEffect, useMemo } from 'react';
import LoginScreen from '../LoginScreen';
import './login-download-preview.css';

/**
 * Public iframe target for /download — always shows login (no session).
 */
export function LoginDownloadPreview() {
  const frame = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('frame') === 'mobile' ? 'mobile' : 'desktop';
  }, []);

  useLayoutEffect(() => {
    const html = document.documentElement;
    html.classList.add('ldp-preview');
    html.lang = 'ar';
    html.dir = 'rtl';
    return () => {
      html.classList.remove('ldp-preview');
    };
  }, []);

  return (
    <div className={`ldp ldp--${frame}`} dir="rtl" lang="ar">
      <LoginScreen onLogin={async () => {}} initialLang="ar" />
    </div>
  );
}