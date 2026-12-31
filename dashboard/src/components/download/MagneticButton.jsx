import { useCallback, useRef } from 'react';

/**
 * @param {object} props
 * @param {'primary' | 'secondary'} [props.variant]
 * @param {string} [props.className]
 * @param {React.ReactNode} props.children
 * @param {string} [props.href]
 * @param {boolean} [props.disabled]
 * @param {() => void} [props.onClick]
 * @param {string} [props.type]
 */
export function MagneticButton({
  variant = 'primary',
  className = '',
  children,
  href,
  disabled,
  onClick,
  type = 'button',
  ...rest
}) {
  const ref = useRef(null);

  const onMove = useCallback((event) => {
    const node = ref.current;
    if (!node || disabled) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = node.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    node.style.setProperty('--magnetic-x', `${x * 0.12}px`);
    node.style.setProperty('--magnetic-y', `${y * 0.18}px`);
  }, [disabled]);

  const onLeave = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    node.style.setProperty('--magnetic-x', '0px');
    node.style.setProperty('--magnetic-y', '0px');
  }, []);

  const classes = `dc-btn dc-btn--${variant} ${className}`.trim();
  const shared = {
    ref,
    className: classes,
    onMouseMove: onMove,
    onMouseLeave: onLeave,
    onFocus: onLeave,
    onBlur: onLeave,
    ...rest,
  };

  if (href && !disabled) {
    return (
      <a href={href} {...shared}>
        <span className="dc-btn__inner">{children}</span>
      </a>
    );
  }

  return (
    <button type={type} disabled={disabled} onClick={onClick} {...shared}>
      <span className="dc-btn__inner">{children}</span>
    </button>
  );
}