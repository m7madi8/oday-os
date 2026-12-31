import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { listenForUiDeployRefresh, tryApplyUiRefresh } from '../lib/uiDeployRefresh';
import { isSessionDirty } from '../lib/shellBridge';
import { C, FONT_HEAD, RADIUS } from '../theme';
import { GhostButton, PrimaryButton } from './ui/Actions';

export function UiDeployRefreshBanner() {
  const [pending, setPending] = useState(null);

  useEffect(() => {
  return listenForUiDeployRefresh(({ buildId }) => {
      if (isSessionDirty()) {
        setPending(buildId);
        return;
      }
      setPending(buildId);
    });
  }, []);

  if (!pending) return null;

  return (
    <aside
      className="os-update-banner os-ui-deploy-banner"
      role="status"
      style={{
        background: C.card,
        border: `1px solid ${C.border}`,
        borderRadius: RADIUS.md,
        margin: '0.5rem 1rem',
      }}
    >
      <p className="text-sm font-semibold" style={{ fontFamily: FONT_HEAD, color: C.ink }}>
        تحديث الواجهة متاح من الخادم
      </p>
      <p className="text-xs mt-1" style={{ color: C.inkSoft }}>
        {isSessionDirty()
          ? 'أكمل العمل الحالي ثم طبّق التحديث لتجنب فقدان التغييرات.'
          : 'يُحمَّل أحدث واجهة من Vercel دون إعادة تثبيت التطبيق.'}
      </p>
      <div className="flex gap-2 mt-2 justify-end">
        <GhostButton onClick={() => setPending(null)}>لاحقاً</GhostButton>
        <PrimaryButton
          onClick={() =>
            void tryApplyUiRefresh({
              reload: window.oday?.ui?.reload ? () => window.oday.ui.reload() : undefined,
            }).then(() => setPending(null))
          }
        >
          <RefreshCw size={15} />
          تحديث الواجهة
        </PrimaryButton>
      </div>
    </aside>
  );
}