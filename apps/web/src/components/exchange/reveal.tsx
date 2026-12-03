'use client';

import { useEffect, useRef, type ElementType, type ReactNode } from 'react';

/**
 * Marks its element `data-revealed` once it enters the viewport. All motion
 * lives in CSS (exchange.module.css, `[data-reveal]`), gated by
 * prefers-reduced-motion and limited to transform and opacity. Content is
 * fully visible without JavaScript: the hidden start state is applied only
 * after this component hydrates and sets `data-armed`.
 */
export function Reveal({
  as: Tag = 'div',
  children,
  className,
  kind = 'rise',
  delay = 0,
  ...rest
}: {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  kind?: 'rise' | 'mask' | 'fade' | 'draw';
  delay?: number;
  id?: string;
  'aria-labelledby'?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (!('IntersectionObserver' in window)) return;
    const rect = node.getBoundingClientRect();
    // Already on screen at hydration: reveal without hiding first (no flash).
    if (rect.top < window.innerHeight * 0.92) {
      node.dataset.revealed = 'true';
      return;
    }
    node.dataset.armed = 'true';
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          if (entry.isIntersecting) {
            node.dataset.revealed = 'true';
            io.disconnect();
          }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.08 },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);
  return (
    <Tag
      ref={ref}
      className={className}
      data-reveal={kind}
      style={
        delay
          ? ({ '--reveal-delay': `${delay}ms` } as React.CSSProperties)
          : undefined
      }
      {...rest}
    >
      {children}
    </Tag>
  );
}
