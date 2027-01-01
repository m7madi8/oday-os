import { isStandaloneDisplay } from './displayMode';
import { isAppleTouchDevice } from '../releases/detectPlatform';

function keyboardInset(win) {
  const vv = win.visualViewport;
  if (!vv) return 0;
  return Math.max(0, win.innerHeight - vv.height - vv.offsetTop);
}

/**
 * Marks iOS / standalone and keeps layout above the software keyboard.
 * @param {Window | null} [win]
 */
export function initIosViewport(win = typeof window === 'undefined' ? null : window) {
  if (!win?.document) return () => {};
  const root = win.document.documentElement;
  const apple = isAppleTouchDevice(win.navigator);
  const standalone = isStandaloneDisplay(win);

  if (apple) root.dataset.ios = 'true';
  else delete root.dataset.ios;

  if (standalone) {
    root.dataset.standalone = 'true';
    root.classList.add('is-standalone');
  } else {
    delete root.dataset.standalone;
    root.classList.remove('is-standalone');
  }

  if (apple && standalone) root.classList.add('ios-standalone');
  else root.classList.remove('ios-standalone');

  const apply = () => {
    const vv = win.visualViewport;
    if (vv) {
      root.style.setProperty('--vv-height', `${Math.round(vv.height)}px`);
      root.style.setProperty('--vv-offset-top', `${Math.round(vv.offsetTop)}px`);
    }
    const inset = keyboardInset(win);
    root.style.setProperty('--keyboard-inset', `${Math.round(inset)}px`);
    root.classList.toggle('is-keyboard', inset > 80);
  };

  apply();
  win.visualViewport?.addEventListener('resize', apply);
  win.visualViewport?.addEventListener('scroll', apply);
  win.addEventListener('resize', apply);
  win.addEventListener('orientationchange', apply);

  return () => {
    win.visualViewport?.removeEventListener('resize', apply);
    win.visualViewport?.removeEventListener('scroll', apply);
    win.removeEventListener('resize', apply);
    win.removeEventListener('orientationchange', apply);
  };
}

export function revealFocusedField(event) {
  const node = event?.currentTarget;
  if (!node || typeof node.scrollIntoView !== 'function') return;
  window.setTimeout(() => {
    node.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' });
  }, 350);
}
