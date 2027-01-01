import { useMemo } from 'react';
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

  return (
    <div className={`ldp ldp--${frame}`} dir="rtl" lang="ar">
      <LoginScreen onLogin={async () => {}} initialLang="ar" />
    </div>
  );
}