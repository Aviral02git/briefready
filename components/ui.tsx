"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "quiet" };

export function Button({ variant = "ghost", className = "", ...p }: BtnProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold transition active:translate-y-px focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-600 focus-visible:ring-offset-2 focus-visible:ring-offset-[#1b1917] disabled:cursor-not-allowed disabled:opacity-40";
  const styles = {
    primary: "bg-[#e2733f] text-black hover:bg-[#ee8556]",
    ghost: "border border-orange-600/40 bg-orange-600/[0.06] text-orange-700 hover:bg-orange-600/15",
    quiet: "text-slate-600 hover:bg-slate-100",
  }[variant];
  return <button type="button" className={`${base} ${styles} btn-${variant} ${className}`} {...p} />;
}

export function AutoTextarea({
  value,
  onChange,
  className = "",
  minRows = 2,
  maxHeight = 420,
  ...rest
}: Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange"> & {
  value: string;
  onChange: (v: string) => void;
  minRows?: number;
  maxHeight?: number;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  // Grow with the text up to a limit, then scroll inside the box: a long paste
  // should not push the rest of the page thousands of pixels down.
  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const needed = el.scrollHeight + 2;
    el.style.height = `${Math.min(needed, maxHeight)}px`;
    el.style.overflowY = needed > maxHeight ? "auto" : "hidden";
  }, [maxHeight]);
  useLayoutEffect(fit, [fit, value]);
  useEffect(() => {
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [fit]);
  return (
    <textarea
      ref={ref}
      rows={minRows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full resize-none rounded-xl border border-slate-200 bg-[#1b1917] px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-orange-600 focus:outline-none focus:ring-4 focus:ring-[#e2733f]/15 ${className}`}
      {...rest}
    />
  );
}

export function Section({
  id,
  step,
  title,
  hint,
  actions,
  tone = "dark",
  children,
}: {
  id: string;
  step?: number;
  title: string;
  hint?: string;
  actions?: React.ReactNode;
  tone?: "dark" | "orange";
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={`${tone === "orange" ? "tone-orange" : "panel"} scroll-mt-20 rounded-2xl p-5 sm:p-8`}>
      <div className="mb-6 grid gap-x-5 gap-y-2 sm:grid-cols-[2.25rem_1fr_auto]">
        {step === undefined ? (
          <span aria-hidden />
        ) : (
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600/10 font-mono text-xs font-semibold tabular-nums text-orange-700 ring-1 ring-orange-600/30" aria-hidden>
            {String(step).padStart(2, "0")}
          </span>
        )}
        <div>
          <h2 id={`${id}-h`} className="text-2xl font-semibold leading-tight tracking-[-0.03em] text-slate-900 sm:text-[1.65rem]">
            {title}
          </h2>
          {hint && <p className="mt-1 max-w-2xl text-sm text-slate-600">{hint}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-start gap-2">{actions}</div>}
      </div>
      <div className="sm:pl-14">{children}</div>
    </section>
  );
}
