import React from 'react';

/** Small shared controls. Everything is at least 40px tall on touch screens. */

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  columns,
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  columns?: number;
}) {
  return (
    <div
      className="grid gap-1 rounded-xl bg-slate-950/60 p-1"
      style={{ gridTemplateColumns: `repeat(${columns ?? options.length}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          aria-pressed={value === o.id}
          className={`min-h-10 rounded-lg px-2 text-[13px] font-medium transition desk:min-h-8 ${
            value === o.id ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Defaults to the value on a 0-100 scale */
  display?: string;
  onChange: (value: number) => void;
}> = ({ label, value, min, max, step = 0.01, display, onChange }) => (
  <label className="flex h-10 items-center gap-3 desk:h-9">
    <span className="w-17 shrink-0 text-[13px] text-slate-300">{label}</span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="slider min-w-0 flex-1"
      style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
    />
    <span className="w-12 shrink-0 text-right text-[13px] tabular-nums text-slate-100">
      {display ?? Math.round(value * 100)}
    </span>
  </label>
);

export const SelectRow: React.FC<{
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { id: string; label: string }[];
}> = ({ label, value, onChange, options }) => (
  <label className="flex min-h-10 items-center gap-3">
    <span className="w-17 shrink-0 text-[13px] text-slate-300">{label}</span>
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-10 min-w-0 flex-1 rounded-lg bg-slate-800 px-2.5 text-[13px] text-slate-100 desk:h-9"
    >
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  </label>
);

export const SwitchRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}> = ({ label, checked, onChange }) => (
  <button
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="flex min-h-10 w-full items-center justify-between gap-3 text-left text-[13px] text-slate-300 desk:min-h-9"
  >
    {label}
    <span
      className={`relative h-6 w-10 shrink-0 rounded-full transition ${
        checked ? 'bg-amber-500' : 'bg-slate-700'
      }`}
    >
      <span
        className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${
          checked ? 'left-5' : 'left-1'
        }`}
      />
    </span>
  </button>
);

export const Section: React.FC<{ title: string; children: React.ReactNode }> = ({
  title,
  children,
}) => (
  <section>
    <h3 className="mb-1.5 text-xs font-semibold text-slate-400">{title}</h3>
    {children}
  </section>
);

export const Hint: React.FC<{ warn?: boolean; children: React.ReactNode }> = ({
  warn,
  children,
}) => (
  <p className={`text-xs leading-snug ${warn ? 'text-rose-300' : 'text-slate-400'}`}>{children}</p>
);
