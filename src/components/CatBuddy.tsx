import { memo, useEffect, useRef, useState } from 'react';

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

// The cat is drawn on a 27 by 19 grid, facing right. One letter is one pixel.
const colours: Record<string, string> = { l: '#c09aff', p: 'var(--purple)', d: '#6f2fd0', w: '#fff', k: '#1a0f2e', n: '#ffc4dd', c: '#dcc6ff' };
const head = [
  '.l.........l.',
  '.pl.......lp.',
  '.pnp.....pnp.',
  '.ppplllllppp.',
  'lpppdpdpdpppl',
  'ppppppppppppp',
  'ppppppppppppp',
  'ppppppppppppp',
  'ppppppppppppp',
  '.pppppccccpp.',
  '..ppppppppp..',
];
const bodies = {
  stand: ['.llllllllllll.', 'pppdppdppppppp', 'pppdppdppppppp', 'pppppppppppppp', '.pppppcccpppp.'],
  sit: ['....lllllll', '...pppppppp', '..ppdpppppp', '.pppdpppccp', '.ppppppcccp', 'pppppppcccp', 'pppppppcccp', 'ppppddpdpdp'],
  loaf: ['..lllllllllll..', '.pppdppdpppppp.', 'pppdppdpppppppp', 'ppppppppppppppp', 'ddddppppppppddd'],
};
const tails = {
  up: ['.pp', '.pp', 'pp.', 'pp.', '.pp', '..p'],
  mid: ['pp..', 'pp..', '.pp.', '.pp.', '..pp'],
  low: ['pp..', '.pp.', '..pp'],
  floor: ['pp...', '.pppp', '..ddd'],
};
type Tail = keyof typeof tails;
// Height of each leg off the floor, back to front, for the four steps of a walk.
const steps = [[0, 1, 0, 1], [0, 0, 1, 0], [1, 0, 1, 0], [0, 1, 0, 0]];

/** Joins neighbouring pixels of one colour, so a whole cat is a few dozen shapes. */
const Pixels = memo(function Pixels({ rows, x, y }: { rows: string[]; x: number; y: number }) {
  return <>{rows.flatMap((row, line) => [...row.matchAll(/([a-z])\1*/g)].map(run => <rect key={`${line}-${run.index}`} x={x + run.index} y={y + line} width={run[0].length} height="1" style={{ fill: colours[run[1]] }} />))}</>;
});

type Eyes = 'open' | 'closed' | 'happy' | 'wide';
function Eye({ x, y, eyes, look }: { x: number; y: number; eyes: Eyes; look: Look }) {
  if (eyes === 'closed') return <rect x={x} y={y + 2} width="3" height="1" style={{ fill: colours.k }} />;
  if (eyes === 'happy') return <Pixels rows={['.w.', 'w.w']} x={x} y={y + 1} />;
  const small = eyes === 'wide';
  return <><rect x={x} y={y - (small ? 1 : 0)} width="3" height={small ? 4 : 3} style={{ fill: colours.w }} />
    <rect x={x + (small ? 1 : look.x)} y={y + (small ? 0 : look.y)} width={small ? 1 : 2} height="2" style={{ fill: colours.k }} /></>;
}

type Look = { x: number; y: number };
type Mode = 'walk' | 'sit' | 'sleep' | 'hop';
type Cat = { mode: Mode; x: number; right: boolean; tick: number; until: number; blink: number; look: Look; still: number };
const WIDTH = 81;
const PIXEL = 3;
const TICK = 110;
const HOP = [0, 6, 12, 15, 15, 12, 6, 0];
const sitting: Cat = { mode: 'sit', x: 2, right: true, tick: 0, until: 30, blink: 24, look: { x: 1, y: 1 }, still: 0 };
const between = (low: number, high: number) => low + Math.floor(Math.random() * (high - low));

function advance(cat: Cat, room: number, held: boolean): Cat {
  const next = { ...cat, tick: cat.tick + 1, still: cat.still + 1, blink: cat.blink > 0 ? cat.blink - 1 : between(18, 46) };
  if (cat.mode === 'hop') return next.tick >= HOP.length ? { ...next, mode: 'sit', tick: 0, until: 26 } : next;
  if (cat.mode === 'sleep') return next;
  // Roughly 50 seconds without attention sends it to sleep.
  if (cat.mode === 'sit' && cat.still > 450) return { ...next, mode: 'sleep', tick: 0 };
  if (held) return { ...next, mode: 'sit', tick: cat.mode === 'sit' ? next.tick : 0, until: next.tick + 12 };
  if (cat.mode === 'sit') return next.tick > cat.until ? { ...next, mode: 'walk', tick: 0, until: between(24, 70), right: cat.x < room / 2 } : next;
  const x = cat.x + (cat.right ? PIXEL : -PIXEL);
  if (x < 0 || x > room) return Math.random() < 0.5 ? { ...next, right: !cat.right } : { ...next, right: !cat.right, mode: 'sit', tick: 0, until: between(22, 60) };
  return next.tick > cat.until ? { ...next, x, mode: 'sit', tick: 0, until: between(22, 60) } : { ...next, x };
}

function CatArt({ cat, happy }: { cat: Cat; happy: boolean }) {
  const { mode, tick } = cat;
  const step = Math.floor(tick / 2) % 4;
  const bob = mode === 'walk' ? step % 2 : mode === 'sleep' ? 5 + (Math.floor(tick / 9) % 2) : 0;
  const eyes: Eyes = mode === 'sleep' ? 'closed' : mode === 'hop' ? 'wide' : happy ? 'happy' : cat.blink < 2 ? 'closed' : 'open';
  const wag = Math.floor(tick / (happy ? 2 : mode === 'walk' ? 3 : 7)) % 4;
  const tail: Tail = mode === 'sleep' ? 'floor' : mode === 'hop' ? 'up' : (['up', 'mid', 'low', 'mid'] as const)[wag];
  const headY = (mode === 'sleep' ? 1 : mode === 'sit' ? 0 : 1) + bob;
  const tailY = { up: 7, mid: 9, low: 12, floor: 16 }[tail] + (mode === 'sit' ? 2 : 0);
  return <svg className="cat-art" viewBox="0 0 27 19" width={WIDTH} height={57} aria-hidden="true" shapeRendering="crispEdges">
    <Pixels rows={tails[tail]} x={mode === 'sit' ? 5 : mode === 'sleep' ? 0 : 1} y={Math.min(tailY, 19 - tails[tail].length)} />
    {mode === 'sit' ? <Pixels rows={bodies.sit} x={8} y={11} /> : mode === 'sleep' ? <Pixels rows={bodies.loaf} x={4} y={14} /> : <>
      {[5, 8, 13, 16].map((x, leg) => { const lift = mode === 'hop' ? 1 : steps[step][leg]; return <rect key={x} x={x - (mode === 'hop' && leg < 2 ? 1 : 0) + (mode === 'hop' && leg > 1 ? 1 : 0)} y={15} width="2" height={4 - lift} style={{ fill: leg % 2 ? colours.p : colours.d }} />; })}
      <Pixels rows={bodies.stand} x={4} y={11} />
    </>}
    <Pixels rows={head} x={12} y={headY} />
    <Eye x={16} y={headY + 5} eyes={eyes} look={cat.look} /><Eye x={21} y={headY + 5} eyes={eyes} look={cat.look} />
    <rect x="19" y={headY + 8} width="2" height="1" style={{ fill: colours.n }} />
  </svg>;
}

export function CatBuddy() {
  const [cat, setCat] = useState(sitting);
  const [mood, setMood] = useState(0);
  const [talking, setTalking] = useState(false);
  const [met, setMet] = useState(() => localStorage.getItem('streamline-cat-met') === 'yes');
  const button = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLSpanElement>(null);
  const held = useRef(false);
  const facing = useRef(true);
  facing.current = cat.right;

  useEffect(() => {
    if (!talking) return;
    const timer = window.setTimeout(() => setTalking(false), 3000);
    return () => window.clearTimeout(timer);
  }, [talking, mood]);

  // Moves only while the cat is on screen, and not at all when the person prefers less motion.
  useEffect(() => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    let seen = true;
    let timer = 0;
    const update = () => {
      window.clearInterval(timer);
      timer = 0;
      if (calm.matches) { setCat(sitting); return; }
      if (seen && !document.hidden) timer = window.setInterval(() => {
        const room = (button.current?.clientWidth ?? 200) - WIDTH - 8 - (localStorage.getItem('streamline-cat-met') === 'yes' ? 0 : 62);
        setCat(current => advance(current, Math.max(room, 0), held.current));
      }, TICK);
    };
    const watcher = new IntersectionObserver(entries => { seen = entries[entries.length - 1].isIntersecting; update(); });
    if (button.current) watcher.observe(button.current);
    document.addEventListener('visibilitychange', update);
    calm.addEventListener('change', update);
    update();
    return () => { window.clearInterval(timer); watcher.disconnect(); document.removeEventListener('visibilitychange', update); calm.removeEventListener('change', update); };
  }, []);

  // The eyes follow the pointer, or the last place that was tapped.
  useEffect(() => {
    let last = 0;
    const onPointer = (event: PointerEvent) => {
      if (event.timeStamp - last < 90 && event.type === 'pointermove') return;
      last = event.timeStamp;
      const box = body.current?.getBoundingClientRect();
      if (!box?.width) return;
      const toRight = event.clientX > box.left + box.width / 2;
      const look = { x: toRight === facing.current ? 1 : 0, y: event.clientY > box.top + 20 ? 1 : 0 };
      setCat(current => (current.look.x === look.x && current.look.y === look.y ? current : { ...current, look }));
    };
    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('pointerdown', onPointer, { passive: true });
    return () => { window.removeEventListener('pointermove', onPointer); window.removeEventListener('pointerdown', onPointer); };
  }, []);

  function poke() {
    setMood(current => (current + between(1, messages.length)) % messages.length);
    setTalking(true);
    setMet(true);
    localStorage.setItem('streamline-cat-met', 'yes');
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setCat(current => ({ ...current, mode: calm ? 'sit' : 'hop', tick: 0, still: 0 }));
  }

  return <div className={`cat-buddy ${talking ? 'is-poked' : ''}`}>
    <div className="cat-message" aria-live="polite">{talking ? messages[mood] : ''}</div>
    <button ref={button} className="cat-poke" type="button" onClick={poke} aria-label="Poke me, the cat" onPointerEnter={event => { if (event.pointerType === 'mouse') held.current = true; }} onPointerLeave={() => { held.current = false; }}>
      <span ref={body} className="cat-body" style={{ transform: `translate(${cat.x}px, ${cat.mode === 'hop' ? -HOP[cat.tick] : 0}px)` }}>
        <span className={cat.right ? '' : 'is-turned'}><CatArt cat={cat} happy={talking} /></span>
        {cat.mode === 'sleep' && <span className={`cat-sleep ${cat.right ? '' : 'is-left'}`} aria-hidden="true"><i>z</i><i>z</i></span>}
      </span>
      {!met && <span className="cat-hint">Poke me</span>}
    </button>
  </div>;
}
