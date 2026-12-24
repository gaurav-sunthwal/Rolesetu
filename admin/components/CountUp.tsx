'use client';

import { useLayoutEffect, useRef } from 'react';

const MS = 600;

/**
 * Text whose number counts up when it appears or changes: "₹1,592" runs from ₹0,
 * and the next refresh runs from there. Text with no single plain number shows as is.
 */
export function CountUp({ value }: { value: string | number }) {
  const text = typeof value === 'number' ? value.toLocaleString('en-IN') : value;
  const ref = useRef<HTMLSpanElement>(null);
  const shown = useRef(0);

  useLayoutEffect(() => {
    const node = ref.current;
    const parts = /^(\D*)([\d,]+)(%?)$/.exec(text);
    if (!node || !parts) return;
    const [, before = '', digits = '', after = ''] = parts;
    const from = shown.current;
    const to = Number(digits.replace(/,/g, ''));
    if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = to;
      return;
    }

    let frame = 0;
    const start = performance.now();
    const draw = (now: number) => {
      const t = Math.min(1, (now - start) / MS);
      const eased = 1 - (1 - t) ** 3;
      node.textContent =
        t < 1
          ? `${before}${Math.round(from + (to - from) * eased).toLocaleString('en-IN')}${after}`
          : text;
      if (t < 1) frame = requestAnimationFrame(draw);
      else shown.current = to;
    };
    draw(start);
    return () => {
      cancelAnimationFrame(frame);
      node.textContent = text;
    };
  }, [text]);

  // Keyed by its text, so React always replaces the node the animation wrote into.
  return (
    <span key={text} ref={ref}>
      {text}
    </span>
  );
}
