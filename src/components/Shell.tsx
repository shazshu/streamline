import { useEffect, useRef, useState, type RefObject } from 'react';
import { Activity, Check, ChevronDown, ChevronRight, CircleHelp, Clapperboard, Command, LayoutDashboard, LogIn, LogOut, Menu, Moon, PanelLeftClose, PanelLeftOpen, Plus, Radio, Search, Settings, Sun, WandSparkles, X, type LucideIcon } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import type { Obs } from '../hooks/useObs';
import type { Page, Theme } from '../types';
import { Avatar } from './Avatar';
import { CatBuddy } from './CatBuddy';
import { Glide } from './ui';

export const pages: Record<Page, { label: string; icon: LucideIcon }> = {
  overview: { label: 'Overview', icon: LayoutDashboard },
  producer: { label: 'AI producer', icon: WandSparkles },
  production: { label: 'Production', icon: Clapperboard },
  streamdeck: { label: 'Stream Deck', icon: Command },
  analytics: { label: 'Analytics', icon: Activity },
  settings: { label: 'Settings & integrations', icon: Settings },
};
const main: Page[] = ['overview', 'producer', 'production', 'streamdeck', 'analytics'];

function useDismiss(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) close(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { close(); ref.current?.querySelector('button')?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);
}

function WorkspaceSwitcher({ account, onCreate, onAuth }: { account: Account; onCreate: () => void; onAuth: () => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDismiss(ref, open, () => setOpen(false));
  const role = account.workspace?.role;
  return <div className="workspace" ref={ref}>
    <button type="button" className="workspace-btn" aria-expanded={account.signedIn ? open : undefined} aria-haspopup={account.signedIn ? 'menu' : undefined} onClick={() => (account.signedIn ? setOpen(value => !value) : onAuth())}>
      <span className="tile"><Radio size={17} /></span>
      <span className="two-line"><strong>{account.signedIn ? account.workspace?.name ?? (account.workspaceError ? 'Unavailable' : 'Loading') : 'Guest workspace'}</strong><small>{account.signedIn ? (role ? role[0].toUpperCase() + role.slice(1) : 'Workspace') : 'Sign in to add more'}</small></span>
      {account.signedIn && <ChevronDown size={16} className="chevron" />}
    </button>
    {open && <div className="menu" role="menu">
      {account.workspaces.map(item => <button type="button" role="menuitemradio" aria-checked={item.id === account.workspaceId} key={item.id} onClick={() => { account.selectWorkspace(item.id); setOpen(false); }}><span>{item.name}</span>{item.id === account.workspaceId && <Check size={16} />}</button>)}
      {account.workspaceError && <><p className="error">{account.workspaceError}</p><button type="button" role="menuitem" onClick={() => void account.reloadWorkspaces()}>Try again</button></>}
      <button type="button" role="menuitem" onClick={() => { setOpen(false); onCreate(); }}><Plus size={16} /><span>New workspace</span></button>
    </div>}
  </div>;
}

type SidebarProps = { page: Page; go: (page: Page) => void; account: Account; open: boolean; onClose: () => void; onCreateWorkspace: () => void; onAuth: () => void; onHelp: () => void };
export function Sidebar({ page, go, account, open, onClose, onCreateWorkspace, onAuth, onHelp }: SidebarProps) {
  const item = (id: Page) => { const { icon: Icon, label } = pages[id]; return <button type="button" key={id} className="nav-item" data-on={page === id} aria-current={page === id ? 'page' : undefined} onClick={() => { go(id); onClose(); }}><Icon size={18} /><span>{label}</span></button>; };
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return <>
    {open && <div className="scrim" onClick={onClose} />}
    <aside className={`sidebar ${open ? 'is-open' : ''}`}>
      <div className="brand"><span className="wordmark"><img src="/streamline-wordmark.webp" alt="STREAMLINE" /></span><button type="button" className="icon-btn close-nav" aria-label="Close menu" onClick={onClose}><X size={18} /></button></div>
      <WorkspaceSwitcher account={account} onCreate={() => { onClose(); onCreateWorkspace(); }} onAuth={() => { onClose(); onAuth(); }} />
      <nav className="nav" aria-label="Main"><Glide className="nav-marker" /><h2>Workspace</h2>{main.map(item)}<h2>System</h2>{item('settings')}</nav>
      <div className="sidebar-end">
        <button type="button" className="help" onClick={() => { onClose(); onHelp(); }}><CircleHelp size={18} /><span className="two-line"><strong>Need a hand?</strong><small>How to connect OBS</small></span><ChevronRight size={16} /></button>
        <CatBuddy />
        <div className="profile"><button type="button" className="profile-open" aria-label={account.signedIn ? `${account.user?.name} Edit profile` : 'Guest Not signed in, sign in'} onClick={() => { onClose(); if (account.signedIn) go('settings'); else onAuth(); }}><Avatar name={account.user?.name} image={account.user?.image} /><span className="two-line"><strong>{account.user?.name ?? 'Guest'}</strong><small>{account.status === 'loading' ? 'Checking' : account.signedIn ? 'Edit profile' : 'Not signed in'}</small></span></button>
          {account.signedIn ? <button type="button" className="icon-btn" aria-label="Sign out" title="Sign out" onClick={() => void account.signOut()}><LogOut size={17} /></button> : <button type="button" className="icon-btn" aria-label="Sign in" title="Sign in" onClick={() => { onClose(); onAuth(); }}><LogIn size={17} /></button>}
        </div>
      </div>
    </aside>
  </>;
}

export function obsStatus(obs: Obs): { tone: 'idle' | 'ok' | 'wait' | 'live'; label: string } {
  if (obs.live) return { tone: 'live', label: 'Live' };
  if (obs.connected) return { tone: 'ok', label: 'OBS connected' };
  if (obs.state === 'connecting') return { tone: 'wait', label: 'Connecting' };
  return { tone: 'idle', label: 'OBS offline' };
}
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);

export function Topbar({ page, obs, theme, navHidden, onToggleNav, onTheme, onObs, onSearch, onMenu }: { navHidden: boolean; onToggleNav: () => void; page: Page; obs: Obs; theme: Theme; onTheme: () => void; onObs: () => void; onSearch: () => void; onMenu: () => void }) {
  const status = obsStatus(obs);
  return <header className="topbar">
    <button type="button" className="icon-btn open-nav" aria-label="Open menu" onClick={onMenu}><Menu size={20} /></button>
    <button type="button" className="icon-btn toggle-nav" aria-label={navHidden ? 'Show menu' : 'Hide menu'} title={navHidden ? 'Show menu' : 'Hide menu'} aria-expanded={!navHidden} onClick={onToggleNav}>{navHidden ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}</button>
    <span className="crumb"><span>Workspace</span><i aria-hidden="true">/</i><b>{pages[page].label}</b></span>
    <button type="button" className="search-btn" aria-label="Search commands" aria-keyshortcuts={isMac ? 'Meta+K' : 'Control+K'} onClick={onSearch}><Search size={17} /><kbd aria-hidden="true">{isMac ? '⌘K' : 'Ctrl K'}</kbd></button>
    <button type="button" className={`pill pill-${status.tone}`} aria-label={`${status.label}. Open OBS connection`} title="OBS connection" onClick={onObs}><i aria-hidden="true" /><span className="wide-only">{status.label}</span><span className="narrow-only">{obs.live ? 'Live' : 'OBS'}</span></button>
    <button type="button" className="icon-btn" aria-label={theme === 'dark' ? 'Use light mode' : 'Use dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'} onClick={onTheme}><span className={`flip ${theme === 'light' ? 'is-done' : ''}`}><Sun size={19} /><Moon size={19} /></span></button>
  </header>;
}
