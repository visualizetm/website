import { useSyncExternalStore } from 'react';
import { readJSON, writeJSON } from '../../shell/storage';

/* What this device does with the notes on the screen (desktop job, part 6), beside the notes themselves: whether they are hidden (a
 * setting of this device in localStorage, never a write to the server), which ones Rob opened anyway while they were, and where the
 * layer would put one more. One small store, so the control in the top bar, the layer and the Stickies page agree. */
const KEY = 'vz_notes_hidden';
let state = { hidden: readJSON(KEY, false) === true, peek: [] };
const subs = new Set();
const put = (next) => { state = { ...state, ...next }; subs.forEach(f => f()); };
const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

export const useScreen = () => useSyncExternalStore(subscribe, () => state);
export const notesHidden = () => state.hidden;
/** Hide every note, or bring them all back. */
export function setNotesHidden(hidden) { if (hidden === state.hidden && !state.peek.length) return; writeJSON(KEY, !!hidden); put({ hidden: !!hidden, peek: [] }); }
/** One note Rob asked for while the rest are hidden: it shows, they stay hidden. */
export const peekNote = (id) => { if (state.hidden && !state.peek.includes(String(id))) put({ peek: [...state.peek, String(id)] }); };

/* The layer knows the room and what is already in it, so a pin from a list asks it for a place. */
let nextPlace = null;
export const setNextPlace = (fn) => { nextPlace = fn; };
export const suggestPlace = () => nextPlace?.() || undefined;
