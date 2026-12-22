// Everything lives in this browser first. Each thing carries `at`, when it last changed,
// so a backup or the other phone can be merged in and the newest one wins.
import { SLOTS, WARDROBE } from './wardrobe.js';

// shortcut: one localStorage blob, rewritten on every change. Fine for years of two people's nights.
const KEY = 'sleepy-pups';
export const PEOPLE = ['biscuit', 'plum'];

const blank = () => ({
  me: 'biscuit',
  profiles: PEOPLE.map((id) => ({ id, name: id[0].toUpperCase() + id.slice(1), pup: id, hat: null, blanket: null, bed: null })),
  entries: [],
});

function read() {
  const data = JSON.parse(localStorage.getItem(KEY)) || blank();
  data.sleeping ||= {};
  data.notes ||= {};
  data.seen ||= {};
  data.sync ||= null;
  // Saved before changes were dated.
  for (const entry of data.entries) entry.at ||= 1;
  for (const profile of data.profiles) profile.at ||= SLOTS.some((slot) => profile[slot]) ? 1 : 0;
  return data;
}
const write = (data) => localStorage.setItem(KEY, JSON.stringify(data));
const change = (edit) => {
  const data = read();
  edit(data);
  write(data);
};
// Later than whatever it replaces, even if the other phone's clock runs ahead.
const after = (old) => Math.max(Date.now(), (old?.at || 0) + 1);

export const load = async () => read();
export const saveMe = async (id) => change((data) => { data.me = id; });

export const saveEntry = async (entry) => change((data) => {
  const old = data.entries.find((e) => e.user === entry.user && e.date === entry.date);
  data.entries = data.entries.filter((e) => e !== old);
  data.entries.push({ ...entry, first: old ? old.first || 0 : Date.now(), at: after(old) });
});

// Outfit slots and the bedtime goal.
export const saveProfile = async (id, changes) => change((data) => {
  const profile = data.profiles.find((p) => p.id === id);
  Object.assign(profile, changes, { at: after(profile) });
});

export const setSleeping = async (id, since) => change((data) => {
  data.sleeping[id] = { since, at: after(data.sleeping[id]) };
});

export const sendNote = async (to, from, text) => change((data) => {
  data.notes[to] = { from, text, at: after(data.notes[to]) };
});
export const readNote = async (id) => change((data) => { data.seen[id] = data.notes[id]?.at; });

// `run` changes each time, so a sync still in flight can't mark a restarted one as up to date.
export const startSync = async (code) => change((data) => { data.sync = { code, since: null, pushed: 0, run: after(data.sync && { at: data.sync.run }) }; });
export const stopSync = async () => change((data) => { data.sync = null; });
export const markSynced = (run, since, pushed) => change((data) => {
  if (data.sync?.run === run) Object.assign(data.sync, { since, pushed });
});

export function itemsOf(data) {
  return [
    ...data.entries.map(({ at, ...value }) => ({ kind: 'entry', id: `${value.user}|${value.date}`, value, at })),
    ...data.profiles.map((p) => ({
      kind: 'profile', id: p.id, at: p.at,
      value: Object.fromEntries([...SLOTS, 'target'].map((key) => [key, p[key] ?? null])),
    })),
    ...Object.entries(data.sleeping).map(([id, { at, ...value }]) => ({ kind: 'sleeping', id, value, at })),
    ...Object.entries(data.notes).map(([id, { at, ...value }]) => ({ kind: 'note', id, value, at })),
  ].filter((item) => item.at > 0);
}

const time = (value) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

// A backup file or the other phone could hold anything, so rebuild each thing from the parts we know.
export function clean(item) {
  const { kind, id, value, at } = item || {};
  if (!Number.isSafeInteger(at) || at <= 0 || !value || typeof value !== 'object') return null;
  if (kind === 'entry') {
    const { user, date, nap, mood, first } = value;
    if (!PEOPLE.includes(user) || !/^\d{4}-\d\d-\d\d$/.test(date) || id !== `${user}|${date}`) return null;
    const bed = time(value.bed);
    const wake = time(value.wake);
    if (Boolean(bed) !== Boolean(wake)) return null;
    return { kind, id, at, value: {
      user, date, bed, wake, nap: Number.isInteger(nap) ? Math.min(180, Math.max(0, nap)) : 0,
      mood: [1, 2, 3, 4].includes(mood) ? mood : null, note: text(value.note, 200),
      target: time(value.target), first: Number.isSafeInteger(first) ? first : 0,
    } };
  }
  if (!PEOPLE.includes(id)) return null;
  if (kind === 'profile') {
    const worn = SLOTS.map((slot) => [slot, WARDROBE.some((w) => w.type === slot && w.id === value[slot]) ? value[slot] : null]);
    return { kind, id, at, value: { ...Object.fromEntries(worn), target: time(value.target) } };
  }
  if (kind === 'sleeping') {
    return { kind, id, at, value: { since: Number.isNaN(Date.parse(value.since)) ? null : String(value.since) } };
  }
  if (kind === 'note' && PEOPLE.includes(value.from)) {
    return { kind, id, at, value: { from: value.from, text: text(value.text, 140) } };
  }
  return null;
}

// Keeps whichever copy of each thing changed last. Returns how many came in.
export function merge(items) {
  const data = read();
  let count = 0;
  for (const { kind, id, value, at } of items.map(clean).filter(Boolean)) {
    if (kind === 'entry') {
      const old = data.entries.find((e) => `${e.user}|${e.date}` === id);
      if (old && old.at >= at) continue;
      data.entries = data.entries.filter((e) => e !== old);
      data.entries.push({ ...value, at });
    } else if (kind === 'profile') {
      const profile = data.profiles.find((p) => p.id === id);
      if (profile.at >= at) continue;
      Object.assign(profile, value, { at });
    } else {
      const box = kind === 'sleeping' ? data.sleeping : data.notes;
      if (box[id]?.at >= at) continue;
      box[id] = { ...value, at };
    }
    count++;
  }
  if (count) write(data);
  return count;
}
