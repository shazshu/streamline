import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Roll } from './ui';

/** Dotted page title. Its dots grow into place, echoing the background. */
export function Heading({ first, second, text, children }: { first: string; second: string; text: string; children?: ReactNode }) {
  return <div className="heading">
    <div><h1>{first} <em>{second}</em></h1><p>{text}</p></div>
    {children && <div className="actions">{children}</div>}
  </div>;
}

export function Panel({ title, note, action, className = '', children }: { title: string; note?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return <section className={`panel ${className}`}>
    <header className="panel-head"><h2>{title}</h2>{note && <span className="panel-note">{note}</span>}{action}</header>
    {children}
  </section>;
}

export function Metric({ label, value, detail, icon: Icon, tone = '' }: { label: string; value: string; detail: string; icon: LucideIcon; tone?: 'live' | 'warn' | '' }) {
  return <div className={`metric ${tone ? `is-${tone}` : ''} ${value === '–' ? 'is-empty' : ''}`}>
    <span className="metric-top">{label}<Icon size={18} /></span>
    <strong><Roll value={value} /></strong>
    <small>{detail}</small>
  </div>;
}

export function Empty({ icon: Icon, title, text, children }: { icon: LucideIcon; title: string; text: string; children?: ReactNode }) {
  return <div className="empty"><span className="empty-icon"><Icon size={22} /></span><strong>{title}</strong><p>{text}</p>{children}</div>;
}

export function Switch({ on, label, detail, disabled, busy, onChange, tone = '' }: { on: boolean; label: string; detail: string; disabled?: boolean; busy?: boolean; onChange: () => void; tone?: 'live' | '' }) {
  return <label className={`switch-row ${disabled ? 'is-disabled' : ''}`}>
    <span><strong>{label}</strong><small>{detail}</small></span>
    <input type="checkbox" role="switch" className={`switch ${tone ? `switch-${tone}` : ''}`} checked={on} disabled={disabled} aria-busy={busy} onChange={onChange} />
  </label>;
}
