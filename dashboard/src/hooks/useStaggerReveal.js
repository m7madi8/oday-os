import { useEffect, useState } from 'react';

/**
 * @param {number} [delayMs]
 */
export function useStaggerReveal(delayMs = 40) {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
  const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setRevealed(true);
      return undefined;
    }
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => setRevealed(true));
    });
    return () => cancelAnimationFrame(id);
  }, []);

  return { revealed, delayMs };
}