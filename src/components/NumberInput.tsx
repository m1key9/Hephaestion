import { useEffect, useRef, useState } from 'react';
import { parseNumber } from '../lib/db';

interface NumberProps {
  label: string;
  decimal: boolean;
  value?: number;
  hint?: number;
  save: (n: number | undefined) => void;
}

export function NumberInput({ label, decimal, value, hint, save }: NumberProps) {
  const ref = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(value?.toString() ?? '');

  // The value can also change from outside, as when a set is ticked. While typing, what was typed wins.
  useEffect(() => {
    if (document.activeElement !== ref.current) setText(value?.toString() ?? '');
  }, [value]);

  return (
    <input
      ref={ref}
      aria-label={label}
      inputMode={decimal ? 'decimal' : 'numeric'}
      maxLength={decimal ? 6 : 4}
      autoComplete="off"
      placeholder={hint?.toString()}
      value={text}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const next = e.target.value.replace(decimal ? /[^\d.,]/g : /\D/g, '');
        setText(next);
        save(parseNumber(next));
      }}
    />
  );
}
