// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { inputClass, parseNumber } from './input';

/** A label above its control; the control gets the generated id. */
export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm text-slate-300">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function TextInput({ className = '', ...props }, ref) {
    return <input ref={ref} className={`${inputClass} ${className}`} {...props} />;
  },
);

export function TextArea({
  className = '',
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${inputClass} py-2 ${className}`} rows={3} {...props} />;
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${inputClass} ${className}`} {...props} />;
}

/** Numeric input that shows the phone's number pad (§5.4 operating principle). */
export function NumberInput({
  value,
  onValueChange,
  decimal = false,
  className = '',
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  decimal?: boolean;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));
  // Follow changes made elsewhere, but keep partial input such as "72." while typing.
  if (parseNumber(text) !== value && !(text.trim() !== '' && parseNumber(text) === undefined)) {
    setText(value === null ? '' : String(value));
  }
  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNumber(e.target.value);
        if (n !== undefined && n !== value) onValueChange(n);
      }}
      onBlur={() => {
        if (parseNumber(text) === undefined) setText(value === null ? '' : String(value));
      }}
      className={`${inputClass} ${className}`}
      {...props}
    />
  );
}
