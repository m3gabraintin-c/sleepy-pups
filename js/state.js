// What every part of the page shares.
import { isoDate } from './sleep.js';
import { syncNow } from './sync.js';

export const $ = (id) => document.getElementById(id);
export const MOODS = ['Wiped out', 'Sleepy', 'Good', 'Sparkling'];
// app.js sets draw, keep.js sets showSync.
export const state = { data: null, me: 'biscuit', today: isoDate(new Date()), draw: async () => {}, showSync: () => {}, syncFailed: false };

export const find = (user, date) => state.data.entries.find((e) => e.user === user && e.date === date);
export const profile = (id) => state.data.profiles.find((p) => p.id === id);
export const partner = () => state.data.profiles.find((p) => p.id !== state.me);

// Trade changes with the other phone, if there is one. The app works the same without it.
export async function share() {
  if (!state.data.sync) return;
  try {
    const arrived = await syncNow();
    state.syncFailed = false;
    if (arrived) await state.draw();
  } catch (error) {
    state.syncFailed = true;
    console.warn('Not shared yet.', error);
  }
  state.showSync();
}

export async function changed() {
  await state.draw();
  share();
}
