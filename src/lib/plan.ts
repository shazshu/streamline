export const games = ['PUBG: BATTLEGROUNDS', 'EA SPORTS FC 26', 'FORTNITE', 'AMNESIA: THE BUNKER', 'OTHER'];
export const vibes = ['Competitive but entertaining', 'Relaxed and community focused', 'High energy and chaotic', 'Challenge run / achievement hunt'];

export type PlanInput = { game: string; vibe: string; notes: string };
export type Plan = { titles: string[]; chosen: number; description: string; tags: string[]; id: number };

/** Local templates only: no AI service is called. */
export function writePlan({ game, vibe, notes }: PlanInput): Plan {
  const name = game === 'OTHER' ? 'my game' : game;
  const short = name.replace(': BATTLEGROUNDS', '').replace('EA SPORTS ', '');
  return {
    titles: [
      `${short} LIVE | ${vibe.includes('Competitive') ? 'Road to the top' : 'Good games, good vibes'} | Come hang out`,
      `WE'RE LIVE. ${short} sessions, unexpected moments & chat decides the chaos`,
      `${short} but anything can happen | LIVE NOW`,
    ],
    chosen: 0,
    description: `We're live with ${name}.\n\n${notes}\n\nDrop into chat, say hello and be part of the stream.\n\n#${short.replace(/[^a-z0-9]/gi, '')} #Gaming #Twitch`,
    tags: ['English', 'Gaming', 'Live', ...(game === 'OTHER' ? [] : [short])],
    id: Date.now(),
  };
}
