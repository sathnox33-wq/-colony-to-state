/** Preset quick-chat phrases. Only these ids can be sent; there is no free text. */
export const PHRASES = [
  { id: 'hi', text: 'Hello!' },
  { id: 'follow', text: 'Follow me!' },
  { id: 'wait', text: 'Wait for me!' },
  { id: 'here', text: 'Over here!' },
  { id: 'ready', text: 'Ready!' },
  { id: 'gg', text: 'Good game!' },
  { id: 'nice', text: 'Nice one!' },
  { id: 'thanks', text: 'Thanks!' },
  { id: 'help', text: 'Help!' },
  { id: 'study', text: "Let's study!" },
  { id: 'boss', text: 'Boss time!' },
  { id: 'brb', text: 'Be right back' },
  { id: 'yes', text: 'Yes' },
  { id: 'no', text: 'No' },
  { id: 'bye', text: 'Goodbye!' },
] as const;
export type PhraseId = (typeof PHRASES)[number]['id'];
export const phraseText = (id: string) => PHRASES.find((p) => p.id === id)?.text;

export const EMOTES = ['wave', 'cheer', 'think', 'laugh', 'bow', 'shrug', 'clap', 'dance', 'salute', 'cry', 'point', 'sleep'] as const;
export type EmoteId = (typeof EMOTES)[number];
