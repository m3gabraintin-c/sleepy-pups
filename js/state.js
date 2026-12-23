// What every part of the page shares.
import { deleteEntry, saveEntry } from './db.js';
import { isoDate } from './sleep.js';
import { syncNow } from './sync.js';

export const $ = (id) => document.getElementById(id);
export const MOODS = ['Wiped out', 'Sleepy', 'Good', 'Sparkling'];
// app.js sets draw, stage (a pup's 3D stage, once it's up) and showTab, keep.js sets showSync.
export const state = {
  data: null, me: 'biscuit', today: isoDate(new Date()), draw: async () => {}, stage: () => null, showTab: () => {}, rollDay: () => {}, showSync: () => {}, syncFailed: false,
};

export const clock = (time) => {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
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

// A short message with one button, above the tab bar.
let hideToast;
export function toast(message, label, action, seconds = 10) {
  $('toast-text').textContent = message;
  $('toast-action').textContent = label;
  $('toast-action').onclick = async () => {
    $('toast').hidden = true;
    await action();
  };
  $('toast').hidden = false;
  clearTimeout(hideToast);
  if (seconds) hideToast = setTimeout(() => { $('toast').hidden = true; }, seconds * 1000);
}

// Deleting is instant, with a moment to take it back.
export async function removeNight(date) {
  const old = find(state.me, date);
  if (!old) return;
  await deleteEntry(state.me, date);
  await changed();
  toast('Night deleted.', 'Undo', async () => {
    await saveEntry(old);
    await changed();
  });
}
