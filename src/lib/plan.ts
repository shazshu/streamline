import { ApiError, api, json } from './api';

export const games = ['PUBG: BATTLEGROUNDS', 'EA SPORTS FC 26', 'FORTNITE', 'AMNESIA: THE BUNKER', 'OTHER'];
const shortNames: Record<string, string> = { 'PUBG: BATTLEGROUNDS': 'PUBG', 'EA SPORTS FC 26': 'FC 26', FORTNITE: 'Fortnite', 'AMNESIA: THE BUNKER': 'Amnesia: The Bunker' };

export type PlanInput = { game: string; custom: string; vibe: string; notes: string };
export type Plan = { category: string; titles: string[]; chosen: number; description: string; tags: string[]; id: number; source?: 'ai' | 'lines'; notice?: string };

/** Ready-made lines, used when nobody is signed in or the AI cannot answer. {g} is the game. */
const library: Record<string, { opening: string; tags: string[]; titles: string[] }> = {
  'Sweaty ranked': {
    opening: 'Ranked {g} today. My aim is warmed up, my decision-making is still loading.',
    tags: ['Ranked', 'Competitive', 'Sweaty'],
    titles: ['My aim is warmed up. My decisions are not', 'I am the {g} random you warned your squad about', '"One more ranked game", said the liar', 'Ranked {g}: confidence high, evidence low', 'I promised to play it safe. Let\'s see how long that lasts', 'If I blame lag in {g}, you are allowed to clip it', 'Watch me overthink every single fight in {g}', 'Playing {g} like rent depends on it'],
  },
  'Chill and cosy': {
    opening: 'Slow {g} and good company today. Bring a drink and tell me about your day.',
    tags: ['Chill', 'Cozy', 'Chatty'],
    titles: ['Low stakes {g}, high quality nonsense', 'Tell me about your day while I lose at {g}', 'Put me on your second monitor. I\'ll behave', 'Quiet {g}, loud opinions', 'I came here to relax. {g} had other plans', 'No sweat, no plan, just {g} and bad advice', 'The {g} stream you can fold laundry to'],
  },
  'Total chaos': {
    opening: 'There was a plan for {g} today. It did not survive the loading screen.',
    tags: ['Chaos', 'Funny', 'Unhinged'],
    titles: ['There was a plan. {g} found it and ate it', 'Every decision I make in {g} gets worse from here', '{g}, but my last two brain cells are in charge', 'Somebody take {g} away from me', 'I have no idea what I\'m doing and I\'m doing it fast', 'This is what happens when nobody supervises {g}', 'Professional {g} player (citation needed)'],
  },
  'Challenge run': {
    opening: 'I gave myself a rule in {g} and I already regret it. Come and see how long I last.',
    tags: ['Challenge', 'ChallengeRun', 'NoGivingUp'],
    titles: ['I made one rule for {g} and I already hate it', 'This {g} challenge was a mistake. I\'m doing it anyway', 'How long until this {g} run breaks me?', 'I don\'t stop until {g} says sorry', 'The rule is simple. Surviving {g} with it is not', 'Place your bets: me or this {g} challenge', 'Nobody asked me to do this in {g}'],
  },
  'Scared to death': {
    opening: 'I am playing {g} with the lights off and I would like that on record as a bad idea.',
    tags: ['Horror', 'Scary', 'JumpScare'],
    titles: ['I\'m not scared of {g}. My chair is just vibrating', 'Lights off, volume up, dignity gone', 'Something in {g} knows I\'m here', 'I refuse to open that door in {g}', 'Come and sit with me. {g} is making noises', 'Heart rate rising, bravery missing', 'If I go quiet in {g}, I\'m hiding'],
  },
  'Learning the game': {
    opening: 'I am still learning {g}, and I am learning it the hard way. Tips are welcome, laughing is allowed.',
    tags: ['Beginner', 'Learning', 'TipsWelcome'],
    titles: ['Explain {g} to me like I\'m five', 'I skipped the {g} tutorial. It shows', 'Learning {g} by making every mistake once', 'Teach me {g} before my team finds out', 'I know what two of the buttons do', 'Bad at {g}, but with great enthusiasm', 'Backseat drivers welcome. I need them in {g}'],
  },
  'Comeback day': {
    opening: '{g} beat me last time. I have thought about it far too much, and I am back.',
    tags: ['Comeback', 'Redemption', 'Determined'],
    titles: ['{g} and I have unfinished business', 'Last time does not count. Today counts', 'This is my redemption arc. Please don\'t check the last episode', 'I\'m back, and I have learned almost nothing', '{g} owes me one good day', 'Hold my water, I\'m fixing my reputation in {g}', 'Every villain gets a comeback. So do I'],
  },
  'Playing with viewers': {
    opening: 'I am playing {g} with whoever is brave enough to join. Say hello in chat to get in.',
    tags: ['ViewerGames', 'PlayWithViewers', 'Community'],
    titles: ['Join my {g} lobby and make me regret it', 'You think you\'re better at {g}? Prove it', 'Chat joins, chat wins, chat never lets me forget it', 'I need teammates for {g}. Standards are low', 'Carry me in {g} and I\'ll say your name nicely', 'My {g} squad is whoever types first', 'Play {g} with me before my friends log on'],
  },
  'Squad night': {
    opening: 'The squad is on {g} tonight. Four opinions, no plan, and somebody is going to get blamed.',
    tags: ['Squad', 'Friends', 'Funny'],
    titles: ['Our {g} plan has too many leaders and no plan', 'Friendships end tonight in {g}', 'One of us is throwing. We will find out who', 'Bad comms, big confidence, {g}', 'I trust my {g} squad with nothing', 'We are a team in the loosest sense of the word', 'Whose idea was {g}? Asking for the argument'],
  },
};
export const vibes = Object.keys(library);

const nameOf = ({ game, custom }: PlanInput) => (game === 'OTHER' ? custom.trim() : game);
const shortOf = (name: string) => shortNames[name] ?? name;
// Twitch tags allow letters and numbers only, up to 25 characters.
const asTag = (value: string) => value.replace(/[^\p{L}\p{N}]/gu, '');

export function writeFromLines(input: PlanInput, avoid: string[] = [], notice?: string): Plan {
  const name = nameOf(input);
  const short = shortOf(name);
  const fill = (line: string) => line.replace(/\{g\}/g, short);
  const lines = library[input.vibe] ?? library[vibes[0]];
  const shuffled = lines.titles.map(fill).map(title => ({ title, order: Math.random() })).sort((a, b) => a.order - b.order).map(item => item.title);
  const fresh = shuffled.filter(title => !avoid.includes(title));
  const titles = (fresh.length >= 2 ? fresh : shuffled).slice(0, 5);
  const notes = input.notes.trim();
  // A short note is the most specific thing we have, so it leads.
  if (notes && notes.length <= 70 && !notes.includes('\n')) titles[0] = `${notes.replace(/[.!\s]+$/, '')}. What could go wrong?`;
  const tag = asTag(short);
  return {
    category: name, titles, chosen: 0, notice, source: 'lines', id: Date.now(),
    description: [fill(lines.opening), notes, 'Come in, say hello, and stay for the part where it goes wrong.'].filter(Boolean).join('\n\n'),
    tags: ['English', ...(tag && tag.length <= 25 ? [tag] : []), ...lines.tags],
  };
}

export async function writeWithAi(input: PlanInput, avoid: string[]): Promise<Plan> {
  const name = nameOf(input);
  try {
    const request = json({ game: shortOf(name), vibe: input.vibe, notes: input.notes, avoid });
    const { data } = await api<{ data: Pick<Plan, 'titles' | 'description' | 'tags'> }>('/api/v1/producer/write', 'The AI writer did not answer.', { ...request, signal: AbortSignal.timeout(45_000) });
    return { ...data, category: name, chosen: 0, source: 'ai', id: Date.now() };
  } catch (error) {
    const known = error instanceof ApiError && ['AI_LIMIT_REACHED', 'AI_UNAVAILABLE', 'UNAUTHORIZED'].includes(error.code);
    return writeFromLines(input, avoid, `${known ? error.message : 'The AI writer did not answer.'} These are ready-made lines instead.`);
  }
}
