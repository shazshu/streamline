import type { CSSProperties } from 'react';
import { ShieldCheck, Sparkles, Tags, WandSparkles } from 'lucide-react';
import { games, vibes, type Plan, type PlanInput } from '../lib/plan';
import type { Notify } from '../types';
import { Empty, Heading, Panel } from '../components/Frame';
import { CopyButton, PrimaryButton } from '../components/ui';

export function Producer({ input, setInput, plan, setPlan, onWrite, notify }: { input: PlanInput; setInput: (input: PlanInput) => void; plan: Plan | null; setPlan: (plan: Plan) => void; onWrite: () => void; notify: Notify }) {
  const title = plan?.titles[plan.chosen] ?? '';
  return <>
    <Heading first="AI stream" second="producer" text="Get a title, description and tags ready before you go live." />
    <div className="grid grid-producer">
      <Panel title="Set the scene"><form className="form" onSubmit={event => { event.preventDefault(); onWrite(); }}>
        <label className="field"><span>Game or category</span><select value={input.game} onChange={event => setInput({ ...input, game: event.target.value })}>{games.map(game => <option key={game} value={game}>{game === 'OTHER' ? 'Other' : game}</option>)}</select></label>
        <label className="field"><span>Stream vibe</span><select value={input.vibe} onChange={event => setInput({ ...input, vibe: event.target.value })}>{vibes.map(vibe => <option key={vibe}>{vibe}</option>)}</select></label>
        <label className="field"><span>What is happening on stream?</span><textarea rows={5} value={input.notes} onChange={event => setInput({ ...input, notes: event.target.value })} /><small>Your plan, a challenge, or anything viewers should know.</small></label>
        <PrimaryButton type="submit" label={plan ? 'Generate again' : 'Generate stream package'} icon={<Sparkles size={17} />} />
        <p className="note"><ShieldCheck size={17} /><span>Written from templates in your browser. It is free, and nothing you type is sent to an AI service.</span></p>
      </form></Panel>
      <Panel title="Your stream package" className="package" action={plan ? <CopyButton value={`${title}\n\n${plan.description}`} label="Copy title and description" notify={notify}>Copy all</CopyButton> : undefined}>
        {plan ? <div key={plan.id} aria-live="polite">
          <div className="block arrive" style={{ '--order': 0 } as CSSProperties}><div className="block-head"><h3>Title</h3><CopyButton value={title} label="Copy title" notify={notify} /></div>
            <div className="titles" role="radiogroup" aria-label="Title">{plan.titles.map((option, index) => <label key={option}><input type="radio" name="title" checked={plan.chosen === index} onChange={() => setPlan({ ...plan, chosen: index })} /><span>{option}</span></label>)}</div></div>
          <div className="block arrive" style={{ '--order': 2 } as CSSProperties}><div className="block-head"><h3>Description</h3><CopyButton value={plan.description} label="Copy description" notify={notify} /></div><p className="prose">{plan.description}</p></div>
          <div className="block arrive" style={{ '--order': 4 } as CSSProperties}><div className="block-head"><h3>Tags</h3></div><ul className="tags">{plan.tags.map(tag => <li key={tag}><Tags size={13} />{tag}</li>)}</ul></div>
        </div> : <Empty icon={WandSparkles} title="Your stream package appears here" text="Choose a game and a vibe, then generate three titles, a description and tags." />}
      </Panel>
    </div>
  </>;
}
