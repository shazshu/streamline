import type { CSSProperties } from 'react';
import { Check, ShieldCheck, Sparkles, Tags, Twitch, WandSparkles } from 'lucide-react';
import type { Account } from '../hooks/useAccount';
import type { TwitchSync } from '../hooks/useTwitchSync';
import { games, vibes, type Plan, type PlanInput } from '../lib/plan';
import type { Notify } from '../types';
import { Empty, Heading, Panel, Switch } from '../components/Frame';
import { CopyButton, PrimaryButton } from '../components/ui';

/** Says plainly what Twitch shows right now, and what to do when it cannot be changed. */
function TwitchStatus({ account, sync, onConnect, onAuth, hasPlan }: { account: Account; sync: TwitchSync; onConnect: () => void; onAuth: () => void; hasPlan: boolean }) {
  const connected = account.twitchStatus === 'connected';
  const loading = account.status === 'loading' || (account.signedIn && account.twitchStatus === 'loading');
  const needsPermission = connected && (!account.canEditChannel || sync.state === 'permission');
  let tone = '';
  let title = 'Send this to Twitch';
  let text = 'Your title, category and tags go straight to your channel when you generate.';
  let action = null;
  if (loading) { title = 'Checking Twitch'; text = 'This takes a moment.'; }
  else if (!account.signedIn) { text = 'Sign in and connect Twitch, and your title is set for you.'; action = <button type="button" className="btn" onClick={onAuth}>Sign in</button>; }
  else if (account.twitchStatus === 'error') { title = 'Twitch did not load'; text = account.twitchError; action = <button type="button" className="btn" onClick={() => void account.loadTwitch()}>Try again</button>; }
  else if (!connected) { text = 'Connect Twitch, and your title is set for you.'; action = <button type="button" className="btn" disabled={account.twitchBusy} onClick={onConnect}>Connect Twitch</button>; }
  else if (needsPermission) { title = 'Allow title changes'; text = account.twitchError || 'Twitch asks you to approve this once. STREAMLINE can then set your title, category and tags.'; action = <button type="button" className="btn" disabled={account.twitchBusy} onClick={onConnect}>{account.twitchBusy ? 'Opening Twitch' : 'Allow on Twitch'}</button>; }
  else if (sync.state === 'saving') { title = 'Updating Twitch'; text = 'Sending your title, category and tags.'; }
  else if (sync.state === 'error') { tone = 'is-error'; title = 'Twitch was not updated'; text = sync.error; action = <button type="button" className="btn" onClick={sync.send}>Try again</button>; }
  else if (sync.inStep && sync.saved) {
    tone = 'is-done';
    title = 'Twitch is updated';
    text = sync.saved.categoryFound === false ? `Title and tags are set. Twitch has no category with that name, so it stays on ${sync.saved.category || 'none'}.` : `Your next stream uses this title in ${sync.saved.category || 'no category'}.`;
  } else if (hasPlan) { title = 'Not on Twitch yet'; text = 'Send it when you are happy with it.'; action = <button type="button" className="btn" onClick={sync.send}>Update Twitch</button>; }
  return <div className={`sync ${tone}`} role="status">
    <span className="tile">{tone === 'is-done' ? <Check size={18} /> : <Twitch size={18} className={sync.state === 'saving' ? 'i-pulse' : ''} />}</span>
    <span><strong>{title}</strong><small>{text}</small></span>{action}
  </div>;
}

export function Producer({ account, sync, onConnect, onAuth, input, setInput, plan, setPlan, onWrite, notify }: { account: Account; sync: TwitchSync; onConnect: () => void; onAuth: () => void; input: PlanInput; setInput: (input: PlanInput) => void; plan: Plan | null; setPlan: (plan: Plan) => void; onWrite: () => void; notify: Notify }) {
  const title = plan?.titles[plan.chosen] ?? '';
  return <>
    <Heading first="AI stream" second="producer" text="Get a title, description and tags ready before you go live." />
    <div className="grid grid-producer">
      <Panel title="Set the scene"><form className="form" onSubmit={event => { event.preventDefault(); onWrite(); }}>
        <label className="field"><span>Game or category</span><select value={input.game} onChange={event => setInput({ ...input, game: event.target.value })}>{games.map(game => <option key={game} value={game}>{game === 'OTHER' ? 'Other' : game}</option>)}</select></label>
        {input.game === 'OTHER' && <label className="field"><span>Name on Twitch</span><input value={input.custom} onChange={event => setInput({ ...input, custom: event.target.value })} placeholder="Just Chatting" maxLength={60} required pattern=".*\S.*" /><small>Type it the way Twitch spells the category.</small></label>}
        <label className="field"><span>Stream vibe</span><select value={input.vibe} onChange={event => setInput({ ...input, vibe: event.target.value })}>{vibes.map(vibe => <option key={vibe}>{vibe}</option>)}</select></label>
        <label className="field"><span>What is happening on stream?</span><textarea rows={5} value={input.notes} onChange={event => setInput({ ...input, notes: event.target.value })} /><small>Your plan, a challenge, or anything viewers should know.</small></label>
        <PrimaryButton type="submit" label={plan ? 'Generate again' : 'Generate stream package'} icon={<Sparkles size={17} />} />
        {sync.ready && <Switch label="Update Twitch automatically" detail={sync.auto ? 'Generating changes your channel straight away' : 'You choose when to send it'} on={sync.auto} onChange={() => sync.setAuto(!sync.auto)} />}
        <p className="note"><ShieldCheck size={17} /><span>Written from templates in your browser. No AI service is used. Only the title, category and tags go to Twitch.</span></p>
      </form></Panel>
      <Panel title="Your stream package" className="package" action={plan ? <CopyButton value={`${title}\n\n${plan.description}`} label="Copy title and description" notify={notify}>Copy all</CopyButton> : undefined}>
        <TwitchStatus account={account} sync={sync} onConnect={onConnect} onAuth={onAuth} hasPlan={Boolean(plan)} />
        {plan ? <div key={plan.id}>
          <div className="block arrive" style={{ '--order': 0 } as CSSProperties}><div className="block-head"><h3>Title</h3><CopyButton value={title} label="Copy title" notify={notify} /></div>
            <div className="titles" role="radiogroup" aria-label="Title">{plan.titles.map((option, index) => <label key={option}><input type="radio" name="title" checked={plan.chosen === index} onChange={() => setPlan({ ...plan, chosen: index })} /><span>{option}</span></label>)}</div></div>
          <div className="block arrive" style={{ '--order': 2 } as CSSProperties}><div className="block-head"><h3>Description</h3><CopyButton value={plan.description} label="Copy description" notify={notify} /></div><p className="prose">{plan.description}</p><p className="hint small">Twitch has no description for a live stream. Copy this for Discord, YouTube or a go-live post.</p></div>
          <div className="block arrive" style={{ '--order': 4 } as CSSProperties}><div className="block-head"><h3>Tags</h3></div><ul className="tags">{plan.tags.map(tag => <li key={tag}><Tags size={13} />{tag}</li>)}</ul></div>
        </div> : <Empty icon={WandSparkles} title="Your stream package appears here" text="Choose a game and a vibe, then generate three titles, a description and tags." />}
      </Panel>
    </div>
  </>;
}
