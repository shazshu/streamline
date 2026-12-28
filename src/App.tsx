import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, TriangleAlert, X } from 'lucide-react';
import { AuthDialog, WorkspaceDialog, type AuthMode } from './components/AccountDialogs';
import { ConfirmDialog, Dialog, type Confirmation } from './components/Dialog';
import { DotField } from './components/DotField';
import { ObsConnection } from './components/ObsConnection';
import { ObsSteps } from './components/ObsForm';
import { Palette, type Command } from './components/Palette';
import { Sidebar, Topbar, pages } from './components/Shell';
import { useAccount } from './hooks/useAccount';
import { isHandheld, useRemote } from './hooks/useRemote';
import { useTwitchSync } from './hooks/useTwitchSync';
import { useObs } from './hooks/useObs';
import { games, vibes, writeFromLines, writeWithAi, type Plan, type PlanInput } from './lib/plan';
import { readyChecks } from './lib/ready';
import { Analytics } from './pages/Analytics';
import { Overview } from './pages/Overview';
import { Producer } from './pages/Producer';
import { Production } from './pages/Production';
import { SettingsPage } from './pages/SettingsPage';
import { StreamDeck } from './pages/StreamDeck';
import type { Notify, Page, Theme } from './types';

type Toast = { id: number; message: string; tone: 'ok' | 'error' };

const twitchResults: Record<string, { message: string; tone: 'ok' | 'error' }> = {
  connected: { message: 'Twitch connected', tone: 'ok' },
  authorization_denied: { message: 'You cancelled on Twitch, so nothing was connected', tone: 'error' },
  invalid_callback: { message: 'Twitch sent an answer STREAMLINE could not read. Try again.', tone: 'error' },
  invalid_or_expired_state: { message: 'That Twitch sign-in expired. Try again.', tone: 'error' },
  connection_failed: { message: 'Twitch did not connect. Try again.', tone: 'error' },
};

/** The package survives the trip to Twitch and back, and a refresh, within this tab. */
function loadPlan(): Plan | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem('streamline-plan') || 'null');
    return saved && Array.isArray(saved.titles) && saved.titles[saved.chosen] && typeof saved.category === 'string' && Array.isArray(saved.tags) ? saved : null;
  } catch {
    return null;
  }
}

export default function App() {
  const [page, setPage] = useState<Page>('overview');
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('streamline-theme') === 'light' ? 'light' : 'dark'));
  const [toast, setToast] = useState<Toast | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode | null>(null);
  const [dialog, setDialog] = useState<'obs' | 'workspace' | 'palette' | 'help' | null>(null);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [planInput, setPlanInput] = useState<PlanInput>({ game: games[0], custom: '', vibe: vibes[0], notes: '' });
  const [writing, setWriting] = useState(false);
  const [navHidden, setNavHidden] = useState(() => localStorage.getItem('streamline-nav') === 'hidden');
  const [navOpen, setNavOpen] = useState(false);
  const [plan, setPlan] = useState<Plan | null>(loadPlan);
  const [guestNote, setGuestNote] = useState(() => localStorage.getItem('streamline-guest-note') !== 'hidden');

  const notify = useCallback<Notify>((message, tone = 'ok') => setToast({ id: Date.now(), message, tone }), []);
  const [previewsOn, setPreviewsOn] = useState(() => localStorage.getItem('streamline-previews') !== 'off');
  const obs = useObs(notify, previewsOn && (page === 'overview' || page === 'production'));
  const checks = readyChecks(obs, plan);
  const account = useAccount(notify, page === 'analytics');
  const remote = useRemote(obs, account.signedIn ? account.user?.id : undefined, notify);

  useEffect(() => {
    localStorage.setItem('streamline-theme', theme);
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#09090b' : '#f5f4f8');
  }, [theme]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), toast.tone === 'error' ? 7000 : 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // The Twitch callback returns here with ?twitch=<result>.
  useEffect(() => {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('twitch');
    if (!result) return;
    setPage(sessionStorage.getItem('streamline-return') === 'producer' ? 'producer' : 'settings');
    sessionStorage.removeItem('streamline-return');
    const known = twitchResults[result] ?? twitchResults.connection_failed;
    notify(known.message, known.tone);
    url.searchParams.delete('twitch');
    window.history.replaceState(window.history.state, document.title, `${url.pathname}${url.search}${url.hash}`);
  }, [notify]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'k' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      if (!document.querySelector('dialog[open]')) setDialog('palette');
    };
    // Looping animations stop while nobody can see them.
    const onVisibility = () => { document.documentElement.classList.toggle('is-tab-hidden', document.hidden); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVisibility); };
  }, []);

  const go = (next: Page) => { setPage(next); window.scrollTo({ top: 0 }); };
  const toggleNav = () => setNavHidden(value => { localStorage.setItem('streamline-nav', value ? 'shown' : 'hidden'); return !value; });
  const writeNow = async () => {
    if (writing) return;
    // Remembers earlier ideas, so asking again brings new ones.
    const used = plan?.titles ?? [];
    if (!account.signedIn) { setPlan(writeFromLines(planInput, used)); return; }
    setWriting(true);
    setPlan(await writeWithAi(planInput, used));
    setWriting(false);
  };
  const togglePreviews = () => setPreviewsOn(value => { localStorage.setItem('streamline-previews', value ? 'off' : 'on'); return !value; });
  const toggleTheme = () => setTheme(value => (value === 'dark' ? 'light' : 'dark'));
  const endStream = () => setConfirmation({ title: 'End your stream?', body: 'This stops the broadcast for everyone watching.', action: 'End stream', onConfirm: () => void obs.stopStream() });
  const disconnectTwitch = () => setConfirmation({ title: 'Disconnect Twitch?', body: 'Analytics stops showing your channel until you connect it again.', action: 'Disconnect Twitch', onConfirm: () => void account.disconnectTwitch() });

  const commands = useMemo<Command[]>(() => {
    const blocked = obs.connected ? undefined : 'Needs OBS';
    const moving = obs.phase === 'starting' || obs.phase === 'stopping' ? 'OBS is busy' : undefined;
    const list: Command[] = [];
    if (!obs.connected) list.push({ id: 'connect', group: 'Stream', label: 'Connect OBS', run: () => setDialog('obs') });
    list.push(
      obs.live ? { id: 'end', group: 'Stream', label: 'End stream', words: 'stop offline', blocked: moving, run: endStream } : { id: 'live', group: 'Stream', label: 'Start stream', words: 'go live broadcast', blocked: blocked ?? moving, run: () => void obs.startStream() },
      { id: 'record', group: 'Stream', label: obs.recording ? 'Stop recording' : 'Start recording', blocked, run: () => void obs.toggleRecording() },
      { id: 'replay', group: 'Stream', label: obs.replayActive ? 'Stop replay buffer' : 'Start replay buffer', blocked, run: () => void obs.toggleReplay() },
      { id: 'save', group: 'Stream', label: 'Save replay', words: 'clip', blocked: blocked ?? (obs.replayActive ? undefined : 'Turn on the replay buffer first'), run: () => void obs.saveReplay() },
    );
    obs.scenes.forEach(scene => list.push({ id: `scene:${scene}`, group: 'Scenes', label: `Switch to ${scene}`, blocked: scene === obs.currentScene ? 'Already on' : undefined, run: () => void obs.switchScene(scene) }));
    obs.audio.forEach(source => list.push({ id: `audio:${source.inputName}`, group: 'Audio', label: `${source.muted ? 'Unmute' : 'Mute'} ${source.inputName}`, run: () => void obs.toggleMute(source) }));
    (Object.keys(pages) as Page[]).forEach(id => list.push({ id: `page:${id}`, group: 'Go to', label: pages[id].label, blocked: id === page ? 'You are here' : undefined, run: () => go(id) }));
    list.push(
      { id: 'plan', group: 'More', label: 'Write title and description', words: 'generate stream package ai producer', run: () => go('producer') },
      { id: 'nav', group: 'More', label: navHidden ? 'Show menu' : 'Hide menu', words: 'sidebar full width navigation', run: toggleNav },
      { id: 'theme', group: 'More', label: theme === 'dark' ? 'Use light theme' : 'Use dark theme', words: 'mode appearance', run: toggleTheme },
    );
    if (obs.connected) list.push({ id: 'disconnect', group: 'More', label: 'Disconnect OBS', run: () => (obs.remote ? remote.leave() : void obs.disconnect()) });
    if (account.status === 'guest') list.push({ id: 'signin', group: 'More', label: 'Sign in', words: 'account log in', run: () => setAuthMode('signin') });
    return list;
  }, [obs, account, remote, page, theme, navHidden]);

  const sync = useTwitchSync(account, plan);
  useEffect(() => { if (plan) sessionStorage.setItem('streamline-plan', JSON.stringify(plan)); }, [plan]);
  const connectFromProducer = () => { sessionStorage.setItem('streamline-return', 'producer'); void account.connectTwitch(); };

  useEffect(() => { if (obs.connected && obs.remote) document.querySelector<HTMLButtonElement>('dialog.obs-dialog [aria-label="Close"]')?.click(); }, [obs.connected, obs.remote]);

  const openObs = () => setDialog('obs');
  return <div className={`app ${navHidden ? 'nav-hidden' : ''}`} data-theme={theme}>
    <DotField />
    <Sidebar page={page} go={go} account={account} open={navOpen} onClose={() => setNavOpen(false)} onCreateWorkspace={() => setDialog('workspace')} onAuth={() => setAuthMode('signin')} onHelp={() => setDialog('help')} />
    <div className="main">
      <Topbar navHidden={navHidden} onToggleNav={toggleNav} page={page} obs={obs} theme={theme} onTheme={toggleTheme} onObs={openObs} onSearch={() => setDialog('palette')} onMenu={() => setNavOpen(true)} />
      <main className="page" key={page}>
        {page === 'overview' && <Overview obs={obs} account={account} checks={checks} go={go} onConnect={openObs} onEndStream={endStream} onAuth={() => setAuthMode('signup')} guestNote={guestNote} onDismissGuest={() => { setGuestNote(false); localStorage.setItem('streamline-guest-note', 'hidden'); }} />}
        {page === 'producer' && <Producer account={account} sync={sync} onConnect={connectFromProducer} onAuth={() => setAuthMode('signin')} input={planInput} setInput={setPlanInput} plan={plan} setPlan={setPlan} writing={writing} onWrite={() => void writeNow()} notify={notify} />}
        {page === 'production' && <Production obs={obs} onConnect={openObs} onEndStream={endStream} />}
        {page === 'streamdeck' && <StreamDeck obs={obs} onConnect={openObs} onEndStream={endStream} />}
        {page === 'analytics' && <Analytics account={account} obs={obs} onAuth={() => setAuthMode('signin')} />}
        {page === 'settings' && <SettingsPage obs={obs} remote={remote} account={account} theme={theme} onTheme={toggleTheme} previewsOn={previewsOn} onPreviews={togglePreviews} onAuth={setAuthMode} onDisconnectTwitch={disconnectTwitch} />}
      </main>
    </div>

    {dialog === 'obs' && <Dialog title={obs.connected ? 'OBS connection' : isHandheld ? 'Connect to your computer' : obs.wasConnected ? 'Reconnect OBS' : 'Connect OBS'} className="obs-dialog" onClose={() => setDialog(null)}>{close => <ObsConnection obs={obs} account={account} remote={remote} onConnected={close} onDisconnect={close} onAuth={() => { close(); window.setTimeout(() => setAuthMode('signin'), 130); }} />}</Dialog>}
    {dialog === 'help' && <Dialog title="Connect OBS" onClose={() => setDialog(null)}>{close => <><p>Do this on the computer that runs OBS. You set it up once.</p><ObsSteps /><div className="actions actions-end"><button type="button" className="btn" onClick={() => { close(); if (!obs.connected) window.setTimeout(openObs, 130); }}>{obs.connected ? 'Done' : 'Connect now'}</button></div></>}</Dialog>}
    {dialog === 'workspace' && <WorkspaceDialog account={account} onClose={() => setDialog(null)} />}
    {dialog === 'palette' && <Palette commands={commands} onClose={() => setDialog(null)} />}
    {authMode && <AuthDialog account={account} initial={authMode} onClose={() => setAuthMode(null)} />}
    {confirmation && <ConfirmDialog {...confirmation} onClose={() => setConfirmation(null)} />}
    <div className="toasts" role="status">{toast && <div key={toast.id} className={`toast toast-${toast.tone}`}>{toast.tone === 'ok' ? <Check size={17} /> : <TriangleAlert size={17} />}<span>{toast.message}</span><button type="button" className="icon-btn" aria-label="Dismiss" onClick={() => setToast(null)}><X size={15} /></button></div>}</div>
  </div>;
}
