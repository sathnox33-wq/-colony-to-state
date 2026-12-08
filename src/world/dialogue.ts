/**
 * Townsfolk dialogue. Everyone in Port Liberty is fictional; real historical figures
 * appear only at key story moments in later stages, and are marked as real history.
 * Any study fact an NPC shares is read word for word from the canonical 100 questions.
 */
export type Mood = 'neutral' | 'happy' | 'think';
export type DAction = 'review' | 'study' | 'party' | 'fact' | 'journal' | 'close';

export interface DLine { text: string; mood?: Mood }
export interface DChoice { label: string; next?: string; action?: DAction }
export interface DNode { lines: DLine[]; choices?: DChoice[] }
export type Script = Record<string, DNode> & { start: DNode };

const bye: DChoice = { label: 'See you around', action: 'close' };

export const DIALOGUE: Record<string, Script> = {
  amos: {
    start: { lines: [{ text: 'Hear ye, hear ye! Fresh questions on the Dispatch Board!', mood: 'happy' }, { text: 'Answer three and the town pays you in shillings. Learning keeps this harbor running.' }],
      choices: [{ label: 'Review at the board', action: 'review' }, { label: 'What else is in town?', next: 'tour' }, bye] },
    tour: { lines: [{ text: 'The Statehouse up the hill keeps all 100 questions at the desk. The tavern is where friends gather for a party.' }, { text: 'And if you find any lost pages blowing about, read them. The archivist dropped six.', mood: 'think' }], choices: [bye] },
  },
  quill: {
    start: { lines: [{ text: 'Mind the ropes! These docks are busier than a beehive.' }, { text: 'One day soon you\'ll captain your own sloop out of this harbor. Fast ships, hidden coves, and cargo the Crown would rather you didn\'t carry.', mood: 'happy' }],
      choices: [{ label: 'When can I sail?', next: 'when' }, bye] },
    when: { lines: [{ text: 'When the Smugglers game launches from that pier (Stage 7). Until then, keep studying. A captain who knows the coast wins races.', mood: 'think' }], choices: [bye] },
  },
  mae: {
    start: { lines: [{ text: 'Shh. The fish are thinking.' }, { text: 'You know, up north the river runs shallow. Folks say there are stones you can hop across, if you watch your feet.', mood: 'think' }], choices: [{ label: 'Thanks for the tip', action: 'close' }] },
  },
  odell: {
    start: { lines: [{ text: 'Easy there, Biscuit. Easy.' }, { text: 'These horses carry riders through the night with news that can\'t wait. Branching roads, storms, the works.', mood: 'happy' }],
      choices: [{ label: 'Can I ride?', next: 'ride' }, bye] },
    ride: { lines: [{ text: 'The Midnight Ride opens in Stage 8. There will be a relaxed practice mode, so nobody gets rushed.' }], choices: [bye] },
  },
  tobias: {
    start: { lines: [{ text: 'Ink on my hands, ink on my nose, ink everywhere.', mood: 'happy' }, { text: 'Between you and me, there\'s a cellar under the shop that the master keeps locked. Codes and ciphers, I think. You\'ll need friends to crack it.', mood: 'think' }], choices: [bye] },
  },
  nell: {
    start: { lines: [{ text: 'Evening comes fast in a harbor town. I light every lamp from the square to the hill.' }, { text: 'Stay out after dark sometime. The lighthouse beam is worth seeing.', mood: 'happy' }], choices: [bye] },
  },
  wren: {
    start: { lines: [{ text: 'I know every shortcut in Port Liberty!', mood: 'happy' }, { text: 'The hedge by Miller\'s Fields? It has a soft spot. Just walk into it. Don\'t tell anyone I told you.', mood: 'think' }], choices: [bye] },
  },
  baker: {
    start: { lines: [{ text: 'Fresh loaves every morning. The windmill grinds the flour and I do the rest.', mood: 'happy' }], choices: [bye] },
  },
  farmer: {
    start: { lines: [{ text: 'Rows of corn as far as the fence goes.' }, { text: 'One day you\'ll farm your own plot over by the paddock. It\'s waiting for you with a sign on it.', mood: 'happy' }], choices: [bye] },
  },
  hattie: {
    start: { lines: [{ text: 'Welcome to the Salt & Pine! Warm fire, cold cider, good company.', mood: 'happy' }, { text: 'Want to play with friends? Post a party code on the board by the wall, or join theirs.' }],
      choices: [{ label: 'Open the party board', action: 'party' }, { label: 'Who comes here?', next: 'who' }, bye] },
    who: { lines: [{ text: 'Sailors, students, the odd smuggler. Abe over there swears there\'s a cache hidden up the river.', mood: 'think' }], choices: [bye] },
  },
  patron: {
    start: { lines: [{ text: 'Smugglers? Never heard of \'em.' }, { text: '...But if I had, I\'d say they stash their crates in the woods across the river, north of the windmill.', mood: 'think' }], choices: [bye] },
  },
  penn: {
    start: { lines: [{ text: 'Welcome to the archive. Every one of the 100 questions is filed here, exactly as written.', mood: 'happy' }, { text: 'Sit at the desk to study, or I can read you something from the files.' }],
      choices: [{ label: 'Study at the desk', action: 'study' }, { label: 'Read me something', action: 'fact' }, { label: 'Quick review here', action: 'review' }, bye] },
  },
};

export const NPC_FALLBACK: Script = { start: { lines: [{ text: 'Good day to you!' }], choices: [bye] } };
