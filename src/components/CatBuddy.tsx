import { useEffect, useState } from 'react';

export function CatBuddy() {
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
      <span className="cat-hint">Poke me</span>
    </button>
  </div>;
}
