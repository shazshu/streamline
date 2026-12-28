import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, Copy } from 'lucide-react';

/** Marks the selected child (`data-on="true"`) with a shape that slides between positions. */
export function Glide({ className = '' }: { className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const place = useRef<(animate: boolean) => void>(() => undefined);
  place.current = animate => {
    const marker = ref.current;
    const target = marker?.parentElement?.querySelector<HTMLElement>('[data-on="true"]');
    if (!marker) return;
    if (!target) {
      marker.style.opacity = '0';
      return;
    }
    const wasHidden = marker.style.opacity !== '1';
    marker.style.transition = animate && !wasHidden ? '' : 'none';
    marker.style.width = `${target.offsetWidth}px`;
    marker.style.height = `${target.offsetHeight}px`;
    marker.style.transform = `translate(${target.offsetLeft}px, ${target.offsetTop}px)`;
    marker.style.opacity = '1';
  };
  useLayoutEffect(() => place.current(true));
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(() => place.current(false));
    observer.observe(parent);
    return () => observer.disconnect();
  }, []);
  return <span ref={ref} className={`glide ${className}`} aria-hidden="true" />;
}

/** The one primary action. Hover or focus swaps the label for what you get. */
export function PrimaryButton({ label, payoff, icon, onClick, disabled, type = 'button' }: { label: string; payoff?: string; icon?: ReactNode; onClick?: () => void; disabled?: boolean; type?: 'button' | 'submit' }) {
  return <button type={type} className={`btn btn-primary ${payoff ? 'has-payoff' : ''}`} onClick={onClick} disabled={disabled} aria-label={label}>
    <span className="swap" aria-hidden="true">
      <span className="swap-label">{icon}<span>{label}</span></span>
      {payoff && <span className="swap-payoff">{icon}<span>{payoff}</span></span>}
    </span>
  </button>;
}

/** Rolls the new value in when it changes, and stays still on first render. */
export function Roll({ value }: { value: string | number }) {
  const first = useRef(value);
  const changed = useRef(false);
  if (first.current !== value) changed.current = true;
  return <span className="roll"><span key={value} className={changed.current ? 'roll-in' : ''}>{value}</span></span>;
}

export function Accordion({ title, summary, children, defaultOpen = false }: { title: string; summary?: ReactNode; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return <div className={`accordion ${open ? 'is-open' : ''}`}>
    <button type="button" className="accordion-head" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}>
      <strong>{title}</strong>
      <span className="accordion-summary">{summary}</span>
      <ChevronDown size={18} />
    </button>
    <div className="accordion-body" id={id}><div><div className="accordion-inner">{children}</div></div></div>
  </div>;
}

export function CopyButton({ value, label, notify, children }: { value: string; label: string; notify: (message: string, tone?: 'ok' | 'error') => void; children?: ReactNode }) {
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!done) return;
    const timer = window.setTimeout(() => setDone(false), 1400);
    return () => window.clearTimeout(timer);
  }, [done]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
    } catch {
      notify('This browser blocked copying. Select the text and copy it instead.', 'error');
    }
  }
  return <button type="button" className={children ? 'btn' : 'icon-btn'} aria-label={children ? undefined : label} title={label} onClick={() => void copy()}>
    <span className={`flip ${done ? 'is-done' : ''}`} aria-hidden="true"><Copy size={17} /><Check size={17} /></span>
    {children && <span>{done ? 'Copied' : children}</span>}
    <span className="sr-only" role="status">{done ? 'Copied' : ''}</span>
  </button>;
}

export type Tone = 'idle' | 'ok' | 'warn' | 'live';
export function Status({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`status tone-${tone}`}><span className="gem" aria-hidden="true" />{children}</span>;
}

const two = (value: number) => String(value).padStart(2, '0');
export function LiveClock({ durationMs, sampledAt }: { durationMs: number; sampledAt: number }) {
  const [, tick] = useState(0);
  useEffect(() => {
    const timer = window.setInterval(() => tick(value => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const seconds = Math.max(0, Math.floor((durationMs + (sampledAt ? Date.now() - sampledAt : 0)) / 1000));
  return <>{two(Math.floor(seconds / 3600))}:{two(Math.floor(seconds / 60) % 60)}:{two(seconds % 60)}</>;
}
