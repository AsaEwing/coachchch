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

/** Number field with −/+ buttons (44×44) for one-handed adjustment (§5.4 operating principle). */
export function StepperInput({
  value,
  onValueChange,
  onStep,
  label,
  decimal = false,
  decrementLabel,
  incrementLabel,
}: {
  value: number | null;
  onValueChange: (value: number | null) => void;
  /** New value for a step down (−1) or up (+1). */
  onStep: (direction: 1 | -1) => number;
  label: string;
  decimal?: boolean;
  decrementLabel: string;
  incrementLabel: string;
}) {
  const button =
    'inline-flex size-11 shrink-0 items-center justify-center rounded-lg bg-slate-700 text-lg text-slate-100 hover:bg-slate-600 focus-visible:outline-2 focus-visible:outline-sky-400';
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        className={button}
        aria-label={decrementLabel}
        onClick={() => onValueChange(onStep(-1))}
      >
        −
      </button>
      <NumberInput
        aria-label={label}
        decimal={decimal}
        value={value}
        onValueChange={onValueChange}
        className="min-w-0 text-center"
      />
      <button
        type="button"
        className={button}
        aria-label={incrementLabel}
        onClick={() => onValueChange(onStep(1))}
      >
        ＋
      </button>
    </div>
  );
}
