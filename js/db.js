// Everything lives in this browser first. Each thing carries `at`, when it last changed,
// so a backup or the other phone can be merged in and the newest one wins.
import { MAX_NAP, TAGS } from './sleep.js';
import { SLOTS, WARDROBE } from './wardrobe.js';

// shortcut: one localStorage blob, rewritten on every change. Fine for years of two people's nights.
const KEY = 'sleepy-pups';
export const PEOPLE = ['biscuit', 'plum'];

export const NAME_MAX = 12;
const firstName = (id) => id[0].toUpperCase() + id.slice(1);

const blank = () => ({
  me: 'biscuit',
  profiles: PEOPLE.map((id) => ({ id, name: firstName(id), pup: id, hat: null, blanket: null, bed: null })),
  entries: [],
});

function read() {
  const data = JSON.parse(localStorage.getItem(KEY)) || blank();
  data.sleeping ||= {};
  data.notes ||= {};
  data.seen ||= {};
  data.sync ||= null;
  // Sharing from before pups could be renamed threw names away, so fetch the whole jar once more.
  if (data.sync && !data.sync.names) Object.assign(data.sync, { since: null, names: true });
  data.removed ||= {}; // deleted nights, by "pup|date", so a sync or an old backup doesn't bring them back
  // Saved before changes were dated.
  for (const entry of data.entries) entry.at ||= 1;
  // A night with nothing in it is a deletion that an older copy of the app couldn't read.
  for (const e of data.entries.filter((entry) => !entry.bed && !entry.nap)) data.removed[`${e.user}|${e.date}`] = e.at;
  data.entries = data.entries.filter((entry) => entry.bed || entry.nap);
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
  const key = `${entry.user}|${entry.date}`;
  const old = data.entries.find((e) => e.user === entry.user && e.date === entry.date);
  data.entries = data.entries.filter((e) => e !== old);
  // Undoing a delete keeps `first`, so the night gets its old place in the dream book.
  data.entries.push({ ...entry, first: old ? old.first || 0 : entry.first ?? Date.now(), at: after(old ?? { at: data.removed[key] }) });
  delete data.removed[key];
});

export const deleteEntry = async (user, date) => change((data) => {
  const old = data.entries.find((e) => e.user === user && e.date === date);
  if (!old) return;
  data.entries = data.entries.filter((e) => e !== old);
  data.removed[`${user}|${date}`] = after(old);
});

// Outfit slots and the bedtime goal.
export const saveProfile = async (id, changes) => change((data) => {
  const profile = data.profiles.find((p) => p.id === id);
  Object.assign(profile, changes, { at: after(profile) });
});

// Names carry their own date, so changing an outfit on one phone can't undo a new name from the other.
// Leaving the name empty brings back the first one.
export const renamePup = async (id, name) => change((data) => {
  const profile = data.profiles.find((p) => p.id === id);
  Object.assign(profile, { name: tidyName(name) || firstName(id), named: after({ at: profile.named }), at: after(profile) });
});

export const setSleeping = async (id, since) => change((data) => {
  data.sleeping[id] = { since, at: after(data.sleeping[id]) };
});

export const sendNote = async (to, from, text) => change((data) => {
  data.notes[to] = { from, text, at: after(data.notes[to]) };
});
export const readNote = async (id) => change((data) => { data.seen[id] = data.notes[id]?.at; });

// `run` changes each time, so a sync still in flight can't mark a restarted one as up to date.
// `ask` is set on a phone that joined, until someone says which pup is theirs.
export const startSync = async (code, ask = false) => change((data) => {
  data.sync = { code, since: null, pushed: 0, run: after(data.sync && { at: data.sync.run }), ask };
});
export const pickPup = async (id) => change((data) => {
  data.me = id;
  if (data.sync) data.sync.ask = false;
});
export const stopSync = async () => change((data) => { data.sync = null; });
export const markSynced = (run, since, pushed) => change((data) => {
  if (data.sync?.run === run) Object.assign(data.sync, { since, pushed });
});

export function itemsOf(data) {
  return [
    ...data.entries.map(({ at, ...value }) => ({ kind: 'entry', id: `${value.user}|${value.date}`, value, at })),
    ...Object.entries(data.removed).map(([id, at]) => {
      const [user, date] = id.split('|');
      return { kind: 'entry', id, value: { user, date, gone: true }, at };
    }),
    ...data.profiles.map((p) => ({
      kind: 'profile', id: p.id, at: p.at,
      value: {
        ...Object.fromEntries([...SLOTS, 'target'].map((key) => [key, p[key] ?? null])),
        ...(p.named ? { name: p.name, named: p.named } : {}),
      },
    })),
    ...Object.entries(data.sleeping).map(([id, { at, ...value }]) => ({ kind: 'sleeping', id, value, at })),
    ...Object.entries(data.notes).map(([id, { at, ...value }]) => ({ kind: 'note', id, value, at })),
  ].filter((item) => item.at > 0);
}

const time = (value) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null);
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const tidyName = (value) => text(value, 200).replace(/\s+/g, ' ').trim().slice(0, NAME_MAX).trim();

// A backup file or the other phone could hold anything, so rebuild each thing from the parts we know.
export function clean(item) {
  const { kind, id, value, at } = item || {};
  if (!Number.isSafeInteger(at) || at <= 0 || !value || typeof value !== 'object') return null;
  if (kind === 'entry') {
    const { user, date, nap, mood, first } = value;
    if (!PEOPLE.includes(user) || !/^\d{4}-\d\d-\d\d$/.test(date) || id !== `${user}|${date}`) return null;
    if (value.gone === true) return { kind, id, at, value: { user, date, gone: true } };
    const bed = time(value.bed);
    const wake = time(value.wake);
    if (Boolean(bed) !== Boolean(wake)) return null;
    return { kind, id, at, value: {
      user, date, bed, wake, awake: bed && Number.isInteger(value.awake) ? Math.min(600, Math.max(0, value.awake)) : 0, nap: Number.isInteger(nap) ? Math.min(MAX_NAP, Math.max(0, nap)) : 0,
      mood: [1, 2, 3, 4].includes(mood) ? mood : null, note: text(value.note, 200),
      tags: Array.isArray(value.tags) ? TAGS.map(([tag]) => tag).filter((tag) => value.tags.includes(tag)) : null,
      target: time(value.target), first: Number.isSafeInteger(first) ? first : 0,
    } };
  }
  if (!PEOPLE.includes(id)) return null;
  if (kind === 'profile') {
    // A phone still on an older copy of the app leaves out the slots it doesn't know, so leave those as they are here.
    const worn = SLOTS.filter((slot) => slot in value).map((slot) => [slot, WARDROBE.some((w) => w.type === slot && w.id === value[slot]) ? value[slot] : null]);
    const name = tidyName(value.name);
    const named = Number.isSafeInteger(value.named) && value.named > 0;
    return { kind, id, at, value: { ...Object.fromEntries(worn), target: time(value.target), ...(name && named ? { name, named: value.named } : {}) } };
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
// `revive` is for restoring a backup: a night in the file comes back even if it was deleted since.
export function merge(items, { revive = false } = {}) {
  const data = read();
  let count = 0;
  for (const { kind, id, value, at } of items.map(clean).filter(Boolean)) {
    if (kind === 'entry') {
      const old = data.entries.find((e) => `${e.user}|${e.date}` === id);
      const gone = data.removed[id];
      const back = revive && gone && !value.gone;
      if ((old?.at ?? gone ?? 0) >= at && !back) continue;
      data.entries = data.entries.filter((e) => e !== old);
      if (value.gone) data.removed[id] = at;
      else {
        delete data.removed[id];
        data.entries.push({ ...value, at: back ? after({ at: gone }) : at });
      }
    } else if (kind === 'profile') {
      const profile = data.profiles.find((p) => p.id === id);
      const { name, named = 0, ...rest } = value;
      const ours = profile.named || 0;
      if (profile.at >= at && ours >= named) continue;
      if (named > ours) Object.assign(profile, { name, named });
      if (at > profile.at) {
        Object.assign(profile, rest, { at });
        if (ours > named) profile.at = after(profile); // the jar has an older name now, so send ours again
      }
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
