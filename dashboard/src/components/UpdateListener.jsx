import { DesktopUpdateBanner } from './DesktopUpdateBanner';
import { UiDeployRefreshBanner } from './UiDeployRefreshBanner';

export function UpdateListener() {
  return (
    <>
      <UiDeployRefreshBanner />
      <DesktopUpdateBanner />
    </>
  );
}
