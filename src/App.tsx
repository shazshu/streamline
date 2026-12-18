
import { useEffect, useMemo, useRef, useState } from 'react';
import OBSWebSocket from 'obs-websocket-js';
import {
  Activity, AudioLines, Bell, Bot, Check, ChevronDown, CircleHelp, Clapperboard,
  Command, Copy, ExternalLink, Gamepad2, Gauge, LayoutDashboard, Link2, Menu,
  MessageSquare, Monitor, Radio, RefreshCw, Settings, ShieldCheck, Sparkles,
  Square, Sun, Moon, Tags, Twitch, Unplug, Video, WandSparkles, Wifi, X, Zap,
  LogIn, LogOut, UserRound, UserPlus
} from 'lucide-react';

type Page = 'overview' | 'producer' | 'production' | 'analytics' | 'settings';
type ObsState = 'disconnected' | 'connecting' | 'connected' | 'error';
type AuthStatus = 'loading' | 'guest' | 'authenticated';
type AuthUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  emailVerified: boolean;
};

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8787';

const navItems: { id: Page; label: string; icon: typeof LayoutDashboard; index: string }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, index: '01' },
  { id: 'producer', label: 'AI producer', icon: WandSparkles, index: '02' },
  { id: 'production', label: 'Production', icon: Clapperboard, index: '03' },
  { id: 'analytics', label: 'Analytics', icon: Activity, index: '04' },
];

const games = ['PUBG: BATTLEGROUNDS', 'EA SPORTS FC 26', 'FORTNITE', 'AMNESIA: THE BUNKER', 'OTHER'];

export default function App() {
  const [page, setPage] = useState<Page>('overview');

  // Authentication
  const [authStatus, setAuthStatus] = useState<AuthStatus>('loading');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [showAuth, setShowAuth] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authError, setAuthError] = useState('');
  const [authMessage, setAuthMessage] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const [obsState, setObsState] = useState<ObsState>('disconnected');
  const [obs, setObs] = useState<OBSWebSocket | null>(null);
  const [obsPassword, setObsPassword] = useState('');
  const [obsHost, setObsHost] = useState('ws://127.0.0.1:4455');
  const [obsError, setObsError] = useState('');
  const [streamActive, setStreamActive] = useState(false);
  const [recording, setRecording] = useState(false);
  const [scenes, setScenes] = useState<string[]>([]);
  const [currentScene, setCurrentScene] = useState('');
  const [streamStats, setStreamStats] = useState({ bitrate: 0, fps: 0, dropped: 0, duration: '00:00:00' });
  const [game, setGame] = useState(games[0]);
  const [vibe, setVibe] = useState('Competitive but entertaining');
  const [streamNotes, setStreamNotes] = useState('Ranked matches, clutch moments and viewer interaction.');
  const [generated, setGenerated] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [toast, setToast] = useState('');
  const [showConnect, setShowConnect] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('streamline-theme') as 'dark' | 'light') || 'dark');

  // Restore an existing account session. If none exists, remain a guest.
  useEffect(() => {
    let active = true;

    async function restoreSession() {
      try {
        const response = await fetch(`${API_URL}/api/auth/get-session`, {
          method: 'GET',
          credentials: 'include',
        });

        if (!response.ok) throw new Error('Session request failed');

        const data = await response.json();

        if (!active) return;

        if (data?.user) {
          setAuthUser(data.user as AuthUser);
          setAuthStatus('authenticated');
        } else {
          setAuthUser(null);
          setAuthStatus('guest');
        }
      } catch {
        if (active) {
          setAuthUser(null);
          setAuthStatus('guest');
        }
      }
    }

    void restoreSession();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('streamline-theme', theme);
  }, [theme]);

  useEffect(() => {
    const savedHost = localStorage.getItem('streamline-obs-host');
    if (savedHost) setObsHost(savedHost);
    return () => { if (obs) void obs.disconnect(); };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 2600);
    return () => window.clearTimeout(t);
  }, [toast]);

  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthError('');
    setAuthMessage('');
    setAuthLoading(true);

    try {
      const endpoint = authMode === 'signup'
        ? '/api/auth/sign-up/email'
        : '/api/auth/sign-in/email';

      const body = authMode === 'signup'
        ? {
            name: authName.trim(),
            email: authEmail.trim(),
            password: authPassword,
          }
        : {
            email: authEmail.trim(),
            password: authPassword,
          };

      const response = await fetch(`${API_URL}${endpoint}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || data?.error) {
        throw new Error(
          data?.message ||
          data?.error?.message ||
          (authMode === 'signup' ? 'Could not create your account.' : 'Sign-in failed. Check your details.')
        );
      }

      if (authMode === 'signup') {
        setAuthMessage('Your account has been created. Check the local Worker terminal for the verification link, then open it to verify your email. After verification, sign in here.');
        setAuthMode('signin');
        setAuthPassword('');
        return;
      }

      const sessionResponse = await fetch(`${API_URL}/api/auth/get-session`, {
        method: 'GET',
        credentials: 'include',
      });

      const sessionData = await sessionResponse.json().catch(() => ({}));

      if (!sessionResponse.ok || !sessionData?.user) {
        throw new Error('Sign-in was accepted, but the session could not be restored. Please try again.');
      }

      setAuthUser(sessionData.user as AuthUser);
      setAuthStatus('authenticated');
      setShowAuth(false);
      setShowProfileMenu(false);
      setAuthPassword('');
      setToast('Signed in successfully');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    try {
      const response = await fetch(`${API_URL}/api/auth/sign-out`, {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) throw new Error('Sign-out failed');

      setAuthUser(null);
      setAuthStatus('guest');
      setShowProfileMenu(false);
      setToast('Signed out. You are now using guest access.');
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not sign out');
    }
  }

  function openAuth(mode: 'signin' | 'signup') {
    setAuthMode(mode);
    setAuthError('');
    setAuthMessage('');
    setAuthPassword('');
    setShowProfileMenu(false);
    setShowAuth(true);
  }

  const statusLabel = obsState === 'connected' ? 'OBS CONNECTED' : obsState === 'connecting' ? 'CONNECTING' : obsState === 'error' ? 'CONNECTION ERROR' : 'OBS OFFLINE';
  const statusClass = obsState === 'connected' ? 'online' : obsState === 'connecting' ? 'pending' : 'offline';

  async function connectOBS() {
    setObsState('connecting'); setObsError('');
    const client = new OBSWebSocket();
    try {
      await client.connect(obsHost, obsPassword || undefined, { rpcVersion: 1 });
      const [sceneData, streamData, recordData, stats] = await Promise.all([
        client.call('GetSceneList'), client.call('GetStreamStatus'), client.call('GetRecordStatus'), client.call('GetStats')
      ]);
      setObs(client);
      setScenes(sceneData.scenes.map((s: any) => String(s.sceneName)));
      setCurrentScene(sceneData.currentProgramSceneName);
      setStreamActive(streamData.outputActive);
      setRecording(recordData.outputActive);
      setStreamStats({ bitrate: 0, fps: Math.round(stats.activeFps || 0), dropped: 0, duration: '00:00:00' });
      setObsState('connected'); setShowConnect(false); setToast('OBS connection established');
      client.on('CurrentProgramSceneChanged', (d: any) => setCurrentScene(String(d.sceneName ?? '')));
      client.on('StreamStateChanged', (d: any) => setStreamActive(Boolean(d.outputActive)));
      client.on('RecordStateChanged', (d: any) => setRecording(Boolean(d.outputActive)));
      client.on('Stats' as any, (d: any) => {
        setStreamStats(s => ({ ...s, fps: Math.round(Number(d.activeFps) || 0), dropped: Number(d.outputSkippedFrames) || 0 }));
      });
      client.on('ConnectionClosed', () => { setObsState('disconnected'); setObs(null); });
    } catch (e) {
      setObsState('error'); setObsError(e instanceof Error ? e.message : 'Unable to connect to OBS.');
      setToast('Could not connect to OBS');
      try { await client.disconnect(); } catch { /* no-op */ }
    }
  }

  async function disconnectOBS() {
    if (obs) { try { await obs.disconnect(); } catch { /* no-op */ } }
    setObs(null); setObsState('disconnected'); setScenes([]); setCurrentScene(''); setStreamActive(false); setRecording(false);
    setToast('OBS disconnected');
  }

  async function obsAction(action: string, args: Record<string, unknown> = {}) {
    if (!obs) { setToast('Connect OBS first'); return; }
    try { await obs.call(action as never, args as never); setToast('Command sent to OBS'); }
    catch (e) { setToast(e instanceof Error ? e.message : 'OBS command failed'); }
  }

  async function refreshScenes() {
    if (!obs) { setToast('Connect OBS first'); return; }
    try {
      const data = await obs.call('GetSceneList');
      setScenes(data.scenes.map((scene: any) => String(scene.sceneName)));
      setCurrentScene(data.currentProgramSceneName);
      setToast('Scene collection refreshed');
    } catch (e) { setToast(e instanceof Error ? e.message : 'Could not refresh scenes'); }
  }

  function generateMetadata() {
    const gameName = game === 'OTHER' ? 'my game' : game;
    const shortGame = gameName.replace(': BATTLEGROUNDS', '').replace('EA SPORTS ', '');
    const options = [
      `${shortGame} LIVE | ${vibe.includes('Competitive') ? 'Road to the top' : 'Good games, good vibes'} | Come hang out`,
      `WE'RE LIVE. ${shortGame} sessions, unexpected moments & chat decides the chaos`,
      `${shortGame} but anything can happen | LIVE NOW`
    ];
    setTitle(options[0]);
    setDescription(`We're live with ${gameName}.\n\n${streamNotes}\n\nDrop into chat, say hello and be part of the stream.\n\n#${shortGame.replace(/[^a-z0-9]/gi, '')} #Gaming #Twitch`);
    setGenerated(true);
    setToast('Three title directions generated');
  }

  async function copyText(value: string) {
    try { await navigator.clipboard.writeText(value); setToast('Copied to clipboard'); }
    catch { setToast('Clipboard access unavailable'); }
  }

  const navLabel = useMemo(() => navItems.find(n => n.id === page)?.label ?? 'Settings', [page]);
  const profileInitial = authUser?.name?.charAt(0)?.toUpperCase() || 'S';

  return <div className="app-shell" data-theme={theme}>
    <DotField />

    <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><img src="/streamline-wordmark.webp" alt="STREAMLINE" /><span className="brand-version">WORKSPACE / 001</span></div>
      <div className="workspace-switch"><div className="workspace-icon"><Radio size={16}/></div><div><strong>Personal studio</strong><small>CREATOR WORKSPACE</small></div><ChevronDown size={14}/></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav>{navItems.map(item => { const Icon = item.icon; return <button key={item.id} className={`nav-item ${page === item.id ? 'active' : ''}`} onClick={() => { setPage(item.id); setSidebarOpen(false); }}><Icon size={17}/><span>{item.label}</span><small>{item.index}</small></button>; })}</nav>
      <div className="nav-caption system-caption">SYSTEM</div>
      <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => { setPage('settings'); setSidebarOpen(false); }}><Settings size={17}/><span>Settings & integrations</span></button>
      <div className="sidebar-bottom">
        <div className="help-card"><div className="help-icon"><CircleHelp size={16}/></div><div><strong>Need a hand?</strong><small>Connection guides & setup</small></div><ExternalLink size={13}/></div>
        <CatBuddy />
        <div className="profile-row">
          <div className="avatar">{authStatus === 'authenticated' ? profileInitial : 'S'}</div>
          <div><strong>{authStatus === 'authenticated' ? authUser?.name : 'Guest workspace'}</strong><small>{authStatus === 'authenticated' ? 'SIGNED IN' : 'GUEST ACCESS'}</small></div>
          <button className="icon-button" title="Account" onClick={() => authStatus === 'authenticated' ? setShowProfileMenu(v => !v) : openAuth('signin')}>
            {authStatus === 'authenticated' ? <UserRound size={16}/> : <LogIn size={16}/>}
          </button>
        </div>
      </div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="topbar-left">
          <button className="mobile-menu icon-button" onClick={() => setSidebarOpen(v => !v)}><Menu size={19}/></button>
          <span className="breadcrumb">WORKSPACE <span>/</span> {navLabel.toUpperCase()}</span>
        </div>
        <div className="topbar-right">
          <button className="theme-toggle icon-button" type="button" onClick={() => setTheme(value => value === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>{theme === 'dark' ? <Sun size={17}/> : <Moon size={17}/>}</button>
          <div className={`connection-pill ${statusClass}`}><span className="status-dot"/>{statusLabel}</div>
          <button className="icon-button notification-button" title="Notifications"><Bell size={17}/><i/></button>
          <button className="top-avatar" onClick={() => authStatus === 'authenticated' ? setShowProfileMenu(v => !v) : openAuth('signin')} title={authStatus === 'authenticated' ? 'Account menu' : 'Sign in'}>
            {authStatus === 'authenticated' ? profileInitial : 'S'}
          </button>
        </div>
      </header>

      {showProfileMenu && authStatus === 'authenticated' && <div className="profile-menu">
        <div className="profile-menu-heading">
          <strong>{authUser?.name}</strong>
          <small>{authUser?.email}</small>
        </div>
        <button onClick={() => { setPage('settings'); setShowProfileMenu(false); }}><Settings size={15}/> Account settings</button>
        <button onClick={() => void handleSignOut()}><LogOut size={15}/> Sign out</button>
      </div>}

      <div className="page-wrap">
        {page === 'overview' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> STREAMING OPERATIONS / 001</div><h1>Command <em>centre.</em></h1><p>Your production workflow, in one place. Ready when you are.</p></div><button className="button button-primary" onClick={() => setShowConnect(true)}>{obsState === 'connected' ? <><Check size={16}/> OBS connected</> : <><Link2 size={16}/> Connect OBS</>}</button></div>
          {authStatus !== 'authenticated' && <div className="guest-banner"><div><strong>You're using STREAMLINE as a guest.</strong><p>Your current preferences stay in this browser. Create an account to access your workspace across devices.</p></div><button className="button button-secondary" onClick={() => openAuth('signup')}><UserPlus size={15}/> Create free account</button></div>}
          <section className="metric-grid">
            <Metric label="STREAM STATUS" value={streamActive ? 'LIVE' : 'OFFLINE'} detail={streamActive ? 'Broadcast is active' : 'Waiting for broadcast'} icon={Radio} accent={streamActive ? 'purple' : ''} />
            <Metric label="OUTPUT FPS" value={obsState === 'connected' ? String(streamStats.fps) : '--'} detail="Frames per second" icon={Gauge}/>
            <Metric label="DROPPED FRAMES" value={obsState === 'connected' ? String(streamStats.dropped) : '--'} detail="Since OBS connected" icon={Activity}/>
            <Metric label="RECORDING" value={recording ? 'ACTIVE' : 'INACTIVE'} detail={recording ? 'Local recording running' : 'No local recording'} icon={Video} accent={recording ? 'purple' : ''}/>
          </section>
          <section className="overview-grid">
            <div className="panel production-panel"><PanelHeader kicker="01 / PRODUCTION" title="Live control" action="OPEN PRODUCTION" onAction={() => setPage('production')}/><div className="live-preview"><div className="preview-top"><span><span className={`status-dot ${streamActive ? 'pulse' : ''}`}/>{streamActive ? 'ON AIR' : 'STANDBY'}</span><span>LOCAL OBS SESSION</span></div><div className="preview-center"><div className="preview-symbol"><Radio size={27}/></div><strong>{streamActive ? 'You are live.' : 'Your stream starts here.'}</strong><small>{obsState === 'connected' ? 'OBS IS CONNECTED AND READY' : 'CONNECT OBS TO ENABLE LIVE CONTROLS'}</small></div><div className="preview-bottom"><span>STREAM OUTPUT</span><span>{obsState === 'connected' ? 'CONNECTED' : 'NOT CONNECTED'}</span></div></div><div className="control-row"><button className="button button-primary" disabled={obsState !== 'connected' || streamActive} onClick={() => void obsAction('StartStream')}><Radio size={15}/> Start stream</button><button className="button button-secondary" disabled={obsState !== 'connected' || !streamActive} onClick={() => void obsAction('StopStream')}><Square size={14}/> Stop stream</button><button className="button button-ghost" disabled={obsState !== 'connected'} onClick={() => void obsAction(recording ? 'StopRecord' : 'StartRecord')}>{recording ? 'Stop recording' : 'Record'}</button></div></div>
            <div className="panel connection-panel"><PanelHeader kicker="02 / CONNECTION" title="OBS status"/><div className="connection-visual"><div className={`connection-orbit ${obsState === 'connected' ? 'is-connected' : ''}`}><div className="orbit-core"><Monitor size={25}/></div><span className="orbit-point"/></div><div className="connection-copy"><strong>{obsState === 'connected' ? 'Connection established' : obsState === 'connecting' ? 'Connecting to OBS...' : 'No active connection'}</strong><small>{obsState === 'connected' ? obsHost : 'OBS Studio · WebSocket 5.x'}</small></div></div>{obsError && <div className="error-message">{obsError}</div>}<div className="connection-footer"><div><span className="mini-label">ENDPOINT</span><strong>{obsHost.replace('ws://', '')}</strong></div><button className="text-button" onClick={() => setShowConnect(true)}>{obsState === 'connected' ? 'MANAGE' : 'SET UP'} <ExternalLink size={12}/></button></div></div>
          </section>
          <section className="lower-grid"><div className="panel quick-panel"><PanelHeader kicker="03 / QUICK ACCESS" title="Production tools"/><div className="tool-list"><ToolRow icon={WandSparkles} title="AI stream producer" detail="Titles, descriptions & stream ideas" onClick={() => setPage('producer')}/><ToolRow icon={AudioLines} title="Audio & scenes" detail="Control your OBS production setup" onClick={() => setPage('production')}/><ToolRow icon={Gauge} title="Stream analytics" detail="Review your broadcast performance" onClick={() => setPage('analytics')}/></div></div><div className="panel checklist-panel"><PanelHeader kicker="04 / PRE-FLIGHT" title="Stream readiness"/><div className="checklist"><CheckItem label="OBS Studio installed" done/><CheckItem label="WebSocket enabled" done={obsState === 'connected'}/><CheckItem label="Production scenes detected" done={scenes.length > 0}/><CheckItem label="Stream output verified" done={obsState === 'connected'}/></div><div className="checklist-note"><ShieldCheck size={15}/> {obsState === 'connected' ? 'Your local production link is active.' : 'Connect OBS to complete your pre-flight check.'}</div></div></section>
          <FooterNote/>
        </>}

        {page === 'producer' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CREATIVE WORKFLOW / 002</div><h1>AI stream <em>producer.</em></h1><p>Build your stream metadata in seconds. No paid AI service required.</p></div><div className="free-chip"><Zap size={14}/> LOCAL GENERATION / FREE</div></div>
          <div className="producer-layout"><section className="panel producer-form"><PanelHeader kicker="01 / INPUT" title="Set the scene"/><div className="form-field"><label>GAME / CATEGORY</label><select value={game} onChange={e => setGame(e.target.value)}>{games.map(g => <option key={g}>{g}</option>)}</select></div><div className="form-field"><label>STREAM VIBE</label><select value={vibe} onChange={e => setVibe(e.target.value)}><option>Competitive but entertaining</option><option>Relaxed and community focused</option><option>High energy and chaotic</option><option>Challenge run / achievement hunt</option></select></div><div className="form-field"><label>WHAT'S HAPPENING ON STREAM?</label><textarea value={streamNotes} onChange={e => setStreamNotes(e.target.value)} rows={5}/><small className="field-hint">Add your stream plan, challenge or anything viewers should know.</small></div><button className="button button-primary generate-button" onClick={generateMetadata}><Sparkles size={16}/> Generate stream package</button><p className="privacy-note"><ShieldCheck size={13}/> Runs locally in your browser. Your input is not sent to an AI provider.</p></section><section className="producer-output"><div className="panel output-panel"><PanelHeader kicker="02 / OUTPUT" title="Your stream package" action="COPY ALL" onAction={() => copyText(`${title}\n\n${description}`)}/>{generated ? <><div className="output-block"><div className="output-label"><span>STREAM TITLE</span><button className="icon-button" onClick={() => void copyText(title)}><Copy size={14}/></button></div><h3>{title}</h3><div className="output-meta">{title.length} CHARACTERS <span/> TITLE OPTION 01</div></div><div className="output-block"><div className="output-label"><span>DESCRIPTION</span><button className="icon-button" onClick={() => void copyText(description)}><Copy size={14}/></button></div><p className="description-output">{description}</p></div><div className="output-block"><div className="output-label"><span>CONTENT TAGS</span></div><div className="tag-cloud">{['English', 'Gaming', 'Live', game.split(':')[0].replace('EA SPORTS ', '')].map(t => <span key={t}><Tags size={11}/>{t}</span>)}</div></div></> : <div className="empty-output"><div className="empty-icon"><Bot size={25}/></div><strong>Your stream package will appear here.</strong><p>Choose a game, set the vibe and generate your first set of metadata.</p></div>}</div><div className="method-note"><div className="method-icon"><Command size={16}/></div><div><strong>How this works</strong><p>STREAMLINE uses a deterministic local content engine in this first build. It is transparent, instant and free. We can add an optional free inference provider later if the product needs richer AI reasoning.</p></div></div></section></div><FooterNote/></>}

        {page === 'production' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> BROADCAST MANAGEMENT / 003</div><h1>Production <em>control.</em></h1><p>Manage your local OBS session without leaving STREAMLINE.</p></div><button className="button button-secondary" onClick={() => setShowConnect(true)}><Link2 size={15}/> {obsState === 'connected' ? 'Connection settings' : 'Connect OBS'}</button></div>
          <div className="production-layout"><section className="panel"><PanelHeader kicker="01 / SCENE COLLECTION" title="Program scenes" action="REFRESH" onAction={() => void refreshScenes()}/>{obsState === 'connected' ? <div className="scene-list">{scenes.map((scene, i) => <button key={scene} className={`scene-item ${currentScene === scene ? 'selected' : ''}`} onClick={() => void obsAction('SetCurrentProgramScene', { sceneName: scene })}><span className="scene-index">{String(i + 1).padStart(2, '0')}</span><span className="scene-name">{scene}</span>{currentScene === scene ? <span className="scene-live"><span className="status-dot"/> PROGRAM</span> : <span className="scene-select">SET SCENE</span>}</button>)}</div> : <EmptyState icon={Monitor} title="No scenes detected" text="Connect OBS to read your scene collection and switch your program scene." onClick={() => setShowConnect(true)}/>}</section><section className="panel"><PanelHeader kicker="02 / OUTPUT CONTROL" title="Broadcast controls"/><div className="broadcast-actions"><div className="broadcast-action"><div><strong>Stream output</strong><small>{streamActive ? 'Broadcast currently live' : 'Broadcast currently stopped'}</small></div><button className={`toggle-button ${streamActive ? 'on' : ''}`} disabled={obsState !== 'connected'} onClick={() => void obsAction(streamActive ? 'StopStream' : 'StartStream')}><span/></button></div><div className="broadcast-action"><div><strong>Local recording</strong><small>{recording ? 'Recording in progress' : 'Recording is stopped'}</small></div><button className={`toggle-button ${recording ? 'on' : ''}`} disabled={obsState !== 'connected'} onClick={() => void obsAction(recording ? 'StopRecord' : 'StartRecord')}><span/></button></div></div><div className="control-warning"><ShieldCheck size={15}/> Controls are disabled until a local OBS connection is established.</div></section><section className="panel audio-panel"><PanelHeader kicker="03 / AUDIO" title="Audio sources"/><EmptyState icon={AudioLines} title="Audio mixer integration" text="The next integration pass will read OBS input sources and add per-source mute and volume controls." onClick={() => setToast('Audio mixer is queued for the next integration pass')}/></section><section className="panel health-panel"><PanelHeader kicker="04 / STREAM HEALTH" title="Output diagnostics"/><div className="health-stats"><div><small>ACTIVE FPS</small><strong>{obsState === 'connected' ? streamStats.fps : '--'}</strong></div><div><small>DROPPED FRAMES</small><strong>{obsState === 'connected' ? streamStats.dropped : '--'}</strong></div><div><small>BITRATE</small><strong>-- <i>KBPS</i></strong></div></div><p className="field-hint">Live output metrics update when OBS reports them. Bitrate sampling is scheduled for the next integration pass.</p></section></div><FooterNote/></>}

        {page === 'analytics' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> PERFORMANCE / 004</div><h1>Stream <em>intelligence.</em></h1><p>A clear view of broadcast performance, without vanity metrics.</p></div><div className="free-chip">LOCAL SESSION DATA</div></div>
          <div className="analytics-notice"><Activity size={17}/><div><strong>Analytics foundation</strong><p>Only metrics returned by your connected OBS session are shown as live. Twitch audience analytics will be added after account authorization. No sample figures are presented as real data.</p></div></div>
          <div className="metric-grid analytics-metrics"><Metric label="CURRENT FPS" value={obsState === 'connected' ? String(streamStats.fps) : '--'} detail="OBS active frame rate" icon={Gauge}/><Metric label="DROPPED FRAMES" value={obsState === 'connected' ? String(streamStats.dropped) : '--'} detail="Output skipped frames" icon={Activity}/><Metric label="BROADCAST" value={streamActive ? 'LIVE' : 'OFFLINE'} detail="OBS output state" icon={Radio}/><Metric label="AUDIENCE" value="--" detail="Connect Twitch to retrieve" icon={Twitch}/></div>
          <section className="panel analytics-empty"><div className="analytics-graphic"><div className="graph-line"/><div className="graph-labels"><span>SESSION START</span><span>LIVE METRICS WILL APPEAR HERE</span></div></div><div className="analytics-empty-copy"><span className="eyebrow">NEXT / TWITCH DATA</span><h2>Bring your channel into focus.</h2><p>Connect Twitch to build a session history with viewer trends, peak audience, follower activity and post-stream comparisons.</p><button className="button button-secondary" onClick={() => setPage('settings')}><Twitch size={15}/> Configure Twitch</button></div></section><FooterNote/></>}

        {page === 'settings' && <>
          <div className="page-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> CONFIGURATION / 005</div><h1>System <em>settings.</em></h1><p>Manage local connections and your STREAMLINE workspace.</p></div></div>
          <div className="settings-layout">
            <section className="panel settings-panel">
              <PanelHeader kicker="01 / ACCOUNT" title="Your account"/>
              {authStatus === 'authenticated' ? <>
                <div className="integration-row"><div className="integration-logo"><UserRound size={19}/></div><div className="integration-copy"><strong>{authUser?.name}</strong><small>{authUser?.email}</small></div><span className="connected-label"><Check size={12}/> SIGNED IN</span></div>
                <p className="settings-description">Your account is connected. Cross-device workspace syncing and saved stream history will be enabled as the cloud data features are implemented.</p>
                <button className="button button-secondary" onClick={() => void handleSignOut()}><LogOut size={15}/> Sign out</button>
              </> : <>
                <div className="integration-row"><div className="integration-logo"><UserRound size={19}/></div><div className="integration-copy"><strong>Guest access</strong><small>No account currently signed in</small></div><span className="coming-soon">GUEST</span></div>
                <p className="settings-description">You can use STREAMLINE without an account. Create one to prepare for cross-device access and persistent workspace data.</p>
                <div className="settings-actions"><button className="button button-primary" onClick={() => openAuth('signup')}><UserPlus size={15}/> Create account</button><button className="button button-secondary" onClick={() => openAuth('signin')}><LogIn size={15}/> Sign in</button></div>
              </>}
            </section>
            <section className="panel settings-panel"><PanelHeader kicker="02 / LOCAL INTEGRATION" title="OBS WebSocket"/><p className="settings-description">Connect to OBS Studio running on this computer. STREAMLINE communicates with OBS locally through its WebSocket server.</p><div className="form-field"><label>WEBSOCKET ADDRESS</label><input value={obsHost} onChange={e => setObsHost(e.target.value)} placeholder="ws://127.0.0.1:4455"/></div><div className="form-field"><label>SERVER PASSWORD <span className="optional-label">OPTIONAL IF AUTH DISABLED</span></label><input type="password" value={obsPassword} onChange={e => setObsPassword(e.target.value)} placeholder="Enter your OBS WebSocket password" autoComplete="new-password"/></div><div className="settings-actions"><button className="button button-primary" onClick={() => { localStorage.setItem('streamline-obs-host', obsHost); void connectOBS(); }}><Link2 size={15}/> Connect to OBS</button>{obsState === 'connected' && <button className="button button-secondary" onClick={() => void disconnectOBS()}><Unplug size={15}/> Disconnect</button>}</div>{obsError && <div className="error-message settings-error">{obsError}</div>}<div className="setup-guide"><strong>Before connecting</strong><ol><li>Open OBS Studio on this computer.</li><li>Go to <b>Tools → WebSocket Server Settings</b>.</li><li>Enable the WebSocket server and confirm the port (default 4455).</li><li>Set a password if authentication is enabled, then connect here.</li></ol></div></section>
            <section className="panel settings-panel"><PanelHeader kicker="03 / PLATFORM INTEGRATION" title="Twitch account"/><div className="integration-row"><div className="integration-logo twitch-logo"><Twitch size={20}/></div><div className="integration-copy"><strong>Twitch</strong><small>Channel details, chat and audience metrics</small></div><span className="coming-soon">NOT CONNECTED</span></div><p className="settings-description">Twitch OAuth is planned for the next integration pass. We will use Twitch's official authorization flow and request only the permissions required for the features you enable.</p><button className="button button-secondary" disabled><Twitch size={15}/> Twitch connection coming next</button><div className="security-note"><ShieldCheck size={16}/><span>Never paste your Twitch client secret or access token into this interface. Authentication will be handled through a secure OAuth flow.</span></div></section>
            <section className="panel settings-panel"><PanelHeader kicker="04 / WORKSPACE" title="Product configuration"/><div className="integration-row"><div className="integration-logo"><Zap size={19}/></div><div className="integration-copy"><strong>STREAMLINE {authStatus === 'authenticated' ? 'account' : 'guest'} profile</strong><small>{authStatus === 'authenticated' ? 'Authenticated account' : 'Preferences stored in this browser'}</small></div><span className="connected-label"><Check size={12}/> ACTIVE</span></div><div className="settings-divider"/><div className="settings-detail"><span>PRODUCT VERSION</span><strong>0.1.0 / FOUNDATION</strong></div><div className="settings-detail"><span>GENERATION ENGINE</span><strong>LOCAL / RULE-BASED</strong></div><div className="settings-detail"><span>DATA MODE</span><strong>{authStatus === 'authenticated' ? 'ACCOUNT SESSION / CLOUD SYNC PENDING' : 'GUEST / LOCAL BROWSER'}</strong></div></section>
          </div><FooterNote/>
        </>}
      </div>
    </main>

    {showAuth && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !authLoading) setShowAuth(false); }}>
      <div className="connect-modal auth-modal">
        <div className="modal-heading">
          <div><span className="eyebrow">STREAMLINE ACCOUNT</span><h2>{authMode === 'signup' ? <>Create your <em>account.</em></> : <>Welcome <em>back.</em></>}</h2></div>
          <button className="icon-button" onClick={() => setShowAuth(false)} disabled={authLoading}><X size={18}/></button>
        </div>
        <p>{authMode === 'signup' ? 'Create an account to prepare your workspace for access across devices.' : 'Sign in to access your STREAMLINE account.'}</p>
        <form onSubmit={handleAuthSubmit}>
          {authMode === 'signup' && <div className="form-field"><label>YOUR NAME</label><input value={authName} onChange={e => setAuthName(e.target.value)} placeholder="Your name" autoComplete="name" required minLength={2}/></div>}
          <div className="form-field"><label>EMAIL ADDRESS</label><input type="email" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" required/></div>
          <div className="form-field"><label>PASSWORD</label><input type="password" value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="At least 8 characters" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} required minLength={8}/></div>
          {authError && <div className="error-message">{authError}</div>}
          {authMessage && <div className="auth-message">{authMessage}</div>}
          <button className="button button-primary auth-submit" type="submit" disabled={authLoading}>
            {authLoading ? 'PLEASE WAIT...' : authMode === 'signup' ? <><UserPlus size={15}/> Create account</> : <><LogIn size={15}/> Sign in</>}
          </button>
        </form>
        <div className="auth-switch">
          {authMode === 'signup' ? <>Already have an account? <button onClick={() => { setAuthMode('signin'); setAuthError(''); setAuthMessage(''); }}>Sign in</button></> : <>New to STREAMLINE? <button onClick={() => { setAuthMode('signup'); setAuthError(''); setAuthMessage(''); }}>Create an account</button></>}
        </div>
        <div className="modal-footnote"><ShieldCheck size={13}/> You can continue using STREAMLINE as a guest without signing in.</div>
      </div>
    </div>}

    {showConnect && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShowConnect(false); }}><div className="connect-modal"><div className="modal-heading"><div><span className="eyebrow">LOCAL INTEGRATION / OBS</span><h2>Connect your <em>studio.</em></h2></div><button className="icon-button" onClick={() => setShowConnect(false)}><X size={18}/></button></div><p>Connect STREAMLINE to OBS Studio running on this computer.</p><div className="form-field"><label>WEBSOCKET ADDRESS</label><input value={obsHost} onChange={e => setObsHost(e.target.value)}/></div><div className="form-field"><label>PASSWORD</label><input type="password" value={obsPassword} onChange={e => setObsPassword(e.target.value)} placeholder="OBS WebSocket password"/></div>{obsError && <div className="error-message">{obsError}</div>}<div className="modal-actions"><button className="button button-secondary" onClick={() => setShowConnect(false)}>Cancel</button><button className="button button-primary" onClick={() => { localStorage.setItem('streamline-obs-host', obsHost); void connectOBS(); }}><Wifi size={15}/> Connect</button></div><div className="modal-footnote"><ShieldCheck size={13}/> Your OBS password is used for this local connection and is not uploaded to a server.</div></div></div>}
    {toast && <div className="toast"><Check size={15}/>{toast}</div>}
  </div>;
}

function Metric({ label, value, detail, icon: Icon, accent = '' }: { label: string; value: string; detail: string; icon: typeof Activity; accent?: string }) {
  return <div className="metric-card"><div className="metric-top"><span>{label}</span><div className="metric-icon"><Icon size={16}/></div></div><strong className={accent}>{value}</strong><small>{detail}</small></div>;
}
function PanelHeader({ kicker, title, action, onAction }: { kicker: string; title: string; action?: string; onAction?: () => void }) {
  return <div className="panel-header"><div><span className="eyebrow">{kicker}</span><h2>{title}</h2></div>{action && <button className="text-button" onClick={onAction}>{action} <ExternalLink size={12}/></button>}</div>;
}
function ToolRow({ icon: Icon, title, detail, onClick }: { icon: typeof Activity; title: string; detail: string; onClick: () => void }) {
  return <button className="tool-row" onClick={onClick}><div className="tool-icon"><Icon size={17}/></div><div><strong>{title}</strong><small>{detail}</small></div><ExternalLink size={14}/></button>;
}
function CheckItem({ label, done }: { label: string; done: boolean }) {
  return <div className="check-item"><span className={`check-box ${done ? 'checked' : ''}`}>{done && <Check size={12}/>}</span><span>{label}</span><small>{done ? 'READY' : 'PENDING'}</small></div>;
}
function EmptyState({ icon: Icon, title, text, onClick }: { icon: typeof Activity; title: string; text: string; onClick?: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><Icon size={23}/></div><strong>{title}</strong><p>{text}</p>{onClick && <button className="text-button" onClick={onClick}>SET UP CONNECTION <ExternalLink size={12}/></button>}</div>;
}
function FooterNote() { return <footer className="page-footer"><span>STREAMLINE / CREATOR OPERATIONS</span><span>BUILT FOR THE WORK BEHIND THE STREAM <i>•</i> V0.1.0</span></footer>; }

function DotField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d', { alpha: true });
    if (!canvas || !context) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spacing = 26;
    const influenceRadius = 150;
    const pointer = { x: -1000, y: -1000, targetX: -1000, targetY: -1000 };
    let width = 0;
    let height = 0;
    let frame = 0;
    let dpr = 1;

    const draw = () => {
      context.clearRect(0, 0, width, height);
      const columns = Math.ceil(width / spacing) + 1;
      const rows = Math.ceil(height / spacing) + 1;

      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++) {
          const baseX = column * spacing + 12;
          const baseY = row * spacing + 12;
          const dx = baseX - pointer.x;
          const dy = baseY - pointer.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const influence = reducedMotion ? 0 : Math.max(0, 1 - distance / influenceRadius);
          const force = influence * influence * 5;
          const angle = Math.atan2(dy, dx);
          const x = baseX + Math.cos(angle) * force;
          const y = baseY + Math.sin(angle) * force;
          const opacity = 0.30 + influence * 0.38;

          context.beginPath();
          context.arc(x, y, 1.05, 0, Math.PI * 2);
          context.fillStyle = `rgba(190, 169, 222, ${opacity})`;
          context.fill();
        }
      }
    };

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    };

    const animate = () => {
      const dx = pointer.targetX - pointer.x;
      const dy = pointer.targetY - pointer.y;
      pointer.x += dx * 0.18;
      pointer.y += dy * 0.18;
      draw();

      if (Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25) {
        frame = window.requestAnimationFrame(animate);
      } else {
        pointer.x = pointer.targetX;
        pointer.y = pointer.targetY;
        draw();
        frame = 0;
      }
    };

    const onPointerMove = (event: PointerEvent) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      if (!frame) frame = window.requestAnimationFrame(animate);
    };

    const onPointerLeave = () => {
      pointer.targetX = -1000;
      pointer.targetY = -1000;
      if (!frame) frame = window.requestAnimationFrame(animate);
    };

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('pointerleave', onPointerLeave);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerleave', onPointerLeave);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="dot-field" aria-hidden="true" />;
}

function CatBuddy() {
  const messages = [
    "Your aim called. It wants a second opinion.",
    "That was almost clean. I'll allow it.",
    "Go live. Your viewers have postponed enough.",
    "Missed that shot? The wall was acting suspicious.",
    "Drink water. You are not a cactus, streamer.",
    "Your bitrate is stable. Your decision-making? Pending.",
    "That was not a warm-up. That was a public rehearsal.",
    "Chat said 'one more game'. Chat is a terrible influence.",
    "The loading screen has seen more commitment than you.",
    "Your stream is live. Your excuses are not.",
    "Maybe check the minimap before filing a missing-person report.",
    "Bold strategy. Let's see if it survives contact with reality.",
    "You can blame lag after checking your settings. In that order.",
    "That clutch was so close it deserves its own documentary.",
    "Your chair has carried this stream. Show it some respect.",
    "Hydrate. Even your GPU gets better cooling than you.",
    "Stop tabbing out. The game is starting to miss you.",
    "The viewers are here. Try not to make this a training video.",
    "A little scuffed? Yes. Unrecoverable? Not even close.",
    "Queue again. Surely the next lobby has better judgement."
  ];
  const [mood, setMood] = useState(0);
  const [poked, setPoked] = useState(false);

  useEffect(() => {
    if (!poked) return;
    const timer = window.setTimeout(() => setPoked(false), 2400);
    return () => window.clearTimeout(timer);
  }, [poked, mood]);

  function pokeCat() {
    setMood(current => {
      if (messages.length < 2) return 0;
      let next = Math.floor(Math.random() * messages.length);
      while (next === current) next = Math.floor(Math.random() * messages.length);
      return next;
    });
    setPoked(true);
  }

  return <div className={`cat-buddy ${poked ? 'is-poked' : ''}`}>
    <div className="cat-message" aria-live="polite">{messages[mood]}</div>
    <button className="cat-poke" type="button" onClick={pokeCat} aria-label="Poke the motivational cat" title="Poke me">
      <span className="cat-walk"><svg className="cat-art" viewBox="0 0 64 64" role="img" aria-hidden="true" shapeRendering="crispEdges">
        <path className="pixel-cat-tail" d="M43 43h8v-6h6v-8h-6v5h-5v5h-3z"/>
        <path className="pixel-cat-body" d="M16 29h32v25h-5v5h-7v-5H26v5h-7v-5h-3z"/>
        <rect className="pixel-cat-leg pixel-cat-leg-a" x="19" y="49" width="8" height="11"/>
        <rect className="pixel-cat-leg pixel-cat-leg-b" x="37" y="49" width="8" height="11"/>
        <rect className="pixel-cat-leg pixel-cat-leg-a" x="21" y="50" width="8" height="10"/>
        <rect className="pixel-cat-leg pixel-cat-leg-b" x="38" y="50" width="8" height="10"/>
        <path className="pixel-cat-head" d="M14 17h6V9h8v5h12V9h8v8h5v23H14z"/>
        <rect className="pixel-cat-eye" x="24" y="25" width="4" height="5"/>
        <rect className="pixel-cat-eye" x="39" y="25" width="4" height="5"/>
        <path className="pixel-cat-nose" d="M32 32h3v3h-3z"/>
        <path className="pixel-cat-mouth" d="M33 35v3h-4m4-3v3h4"/>
      </svg></span>
      <span className="cat-poke-orb"/>
      <span className="cat-hint">POKE ME</span>
    </button>
  </div>;
}
