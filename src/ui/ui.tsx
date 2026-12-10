import { ReactNode } from "react";

export const cx = (...a: (string | false | undefined | null)[]) => a.filter(Boolean).join(" ");

export function Btn({
  children,
  onClick,
  active,
  tone = "default",
  title,
  className,
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  active?: boolean;
  tone?: "default" | "primary" | "danger" | "ghost";
  title?: string;
  className?: string;
  disabled?: boolean;
}) {
  const tones = {
    default: "bg-white/8 hover:bg-white/15 text-slate-100 border-white/10",
    primary: "bg-gradient-to-b from-sky-400 to-sky-600 hover:from-sky-300 hover:to-sky-500 text-white border-sky-300/40 shadow-lg shadow-sky-900/40",
    danger: "bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 border-rose-400/20",
    ghost: "bg-transparent hover:bg-white/10 text-slate-300 border-transparent",
  };
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors select-none disabled:opacity-40 disabled:pointer-events-none",
        tones[tone],
        active && "!bg-sky-500/30 !border-sky-300/60 !text-sky-100",
        className
      )}
    >
      {children}
    </button>
  );
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-2 py-1">
      <span className="w-20 shrink-0 text-[11px] uppercase tracking-wide text-slate-400">{label}</span>
      <div className="flex-1 flex items-center gap-1.5 min-w-0">{children}</div>
    </label>
  );
}

export function Num({
  value,
  onChange,
  step = 0.1,
  min,
  max,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  step?: number;
  min?: number;
  max?: number;
  className?: string;
}) {
  return (
    <input
      type="number"
      value={Number.isFinite(value) ? Math.round(value * 1000) / 1000 : 0}
      step={step}
      min={min}
      max={max}
      onChange={(e) => {
        const v = parseFloat(e.target.value);
        if (Number.isFinite(v)) onChange(v);
      }}
      className={cx("w-full min-w-0 bg-black/30 border border-white/10 rounded-md px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-sky-400", className)}
    />
  );
}

export function Sel<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="w-full min-w-0 bg-[#141a2b] border border-white/10 rounded-md px-2 py-1 text-xs text-slate-100 focus:outline-none focus:border-sky-400"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function ColorIn({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-8 h-7 rounded-md border border-white/15 bg-transparent cursor-pointer p-0"
      />
      <span className="text-[10px] text-slate-400 font-mono">{value}</span>
    </div>
  );
}

export function Slider({
  value,
  min,
  max,
  step,
  onChange,
  fmt,
}: {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  fmt?: (v: number) => string;
}) {
  return (
    <>
      <input
        type="range"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="flex-1 accent-sky-400 min-w-0"
      />
      <span className="w-14 text-right text-[11px] text-slate-300 font-mono">{fmt ? fmt(value) : value.toFixed(2)}</span>
    </>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="border-b border-white/8 px-3 py-2.5">
      <div className="flex items-center justify-between mb-1.5">
        <h4 className="text-[11px] font-bold uppercase tracking-widest text-sky-300/90">{title}</h4>
        {right}
      </div>
      {children}
    </div>
  );
}
