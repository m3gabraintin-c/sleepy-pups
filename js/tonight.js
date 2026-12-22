// The Goodnight and Good morning buttons, the bedtime goal and the notes between pups.
import { readNote, saveEntry, saveProfile, sendNote, setSleeping } from './db.js';
import { dreams, postcard } from './dreams.js';
import { art, el } from './dom.js';
import { calendarFile, download, googleLink } from './reminder.js';
import { addDays, dayMinutes, formatMinutes, GOAL_WINDOW, isoDate, MAX_NAP, MAX_NIGHT, ON_TIME_STARS, starsFor } from './sleep.js';
import { $, changed, find, MOODS, partner, profile, state } from './state.js';

const TOO_SHORT = 30;
const FORGOTTEN = 24 * 3600000; // a Goodnight this old was never followed up
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const clock = (time) => {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};
export const sleepingSince = (id) => {
  const since = state.data.sleeping[id]?.since;
  return since && Date.now() - Date.parse(since) < FORGOTTEN ? since : null;
};
// The morning a night that started then ends on.
export const morningAfter = (since) => {
  const start = new Date(since);
  return start.getHours() < 12 ? isoDate(start) : addDays(isoDate(start), 1);
};

let message = ''; // something to say until the next tap
let openLog; // app.js: show a date in the log form
export const say = (text) => { message = text; };

async function goodnight() {
  say('');
  await setSleeping(state.me, new Date().toISOString());
  await changed();
}

async function goodMorning() {
  const { me } = state;
  const start = new Date(sleepingSince(me));
  const now = new Date();
  const length = Math.round((now - start) / 60000);
  await setSleeping(me, null);
  if (length < TOO_SHORT) {
    say(`That was only ${formatMinutes(Math.max(0, length))}, so nothing was saved.`);
  } else if (length > MAX_NIGHT) {
    say("It's been over 14 hours. Set the time you woke up below, then save.");
    await changed();
    openLog(isoDate(now), { bed: hhmm(start) });
    return;
  } else {
    const date = isoDate(now);
    const old = find(me, date);
    // A short sleep in the daytime, or on a day that already has its night, is a nap.
    const daytime = start.getHours() >= 9 && start.getHours() < 20;
    const nap = length <= MAX_NAP && (daytime || Boolean(old?.bed));
    const minutes = Math.round(length / 15) * 15;
    const kept = { user: me, date, mood: old?.mood ?? null, note: old?.note || '' };
    await saveEntry(nap
      ? { ...kept, bed: old?.bed ?? null, wake: old?.wake ?? null, nap: Math.min(MAX_NAP, (old?.nap || 0) + minutes), target: old?.target ?? null }
      : { ...kept, bed: hhmm(start), wake: hhmm(now), nap: old?.nap || 0, target: old?.bed ? old.target : profile(me).target ?? null });
    say(nap ? `Saved a ${formatMinutes(minutes)} nap.` : '');
  }
  await changed();
}

export function drawTonight() {
  const { me, today, data } = state;
  const since = sleepingSince(me);
  const entry = find(me, today);
  const morning = !since && entry?.bed;
  document.body.classList.toggle('night', Boolean(since));

  $('sleep-button').textContent = since ? 'Good morning' : 'Goodnight';
  $('sleep-since').hidden = $('sleep-cancel').hidden = !since;
  if (since) $('sleep-since').textContent = `Tucked in at ${clock(hhmm(new Date(since)))}.`;

  const stars = morning ? starsFor(entry) : 0;
  $('morning').textContent = message || (morning
    ? `Last night: ${formatMinutes(dayMinutes(entry))}, ${stars} ${stars === 1 ? 'star' : 'stars'}.` : '');
  $('morning-moods').hidden = !morning || Boolean(entry.mood);
  const card = morning && dreams(data.entries, me).find((c) => c.entry.date === today);
  $('reveal').replaceChildren(...(card ? [postcard(card, profile(me))] : []));

  const { target } = profile(me);
  if (document.activeElement !== $('target')) $('target').value = target || '';
  $('target-hint').textContent = target
    ? `In bed within ${GOAL_WINDOW} minutes of ${clock(target)} earns ${ON_TIME_STARS} bonus stars.`
    : `Pick a time to earn ${ON_TIME_STARS} bonus stars on nights you stick to it.`;
  $('reminders').hidden = !target;
  if (target) $('remind-google').href = googleLink(today, target);

  $('note-to').textContent = partner().name;
  const note = data.notes[me];
  const unread = Boolean(note?.text) && data.seen[me] !== note.at;
  $('inbox').hidden = !unread;
  if (unread) $('inbox-text').textContent = `${profile(note.from).name} left you a note: “${note.text}”`;
}

export function setupTonight({ showInLog }) {
  openLog = showInLog;
  $('morning-moods').querySelector('.faces').append(...MOODS.map((name, i) => el('button', {
    type: 'button', className: 'face',
    onclick: async () => {
      await saveEntry({ ...find(state.me, state.today), mood: i + 1 });
      await changed();
    },
  }, art('0 0 64 64', [{ id: `mood-${i + 1}` }]), el('span', {}, name))));
  $('sleep-button').addEventListener('click', async () => {
    $('sleep-button').disabled = true; // a double tap would undo itself
    try {
      await (sleepingSince(state.me) ? goodMorning() : goodnight());
      // Left open overnight: start the new day fresh.
      if (isoDate(new Date()) !== state.today) location.reload();
    } catch {
      $('morning').textContent = "That didn't save. Try again.";
    }
    setTimeout(() => { $('sleep-button').disabled = false; }, 600);
  });
  $('sleep-cancel').addEventListener('click', async () => {
    await setSleeping(state.me, null);
    say('');
    await changed();
  });
  $('target').addEventListener('change', async () => {
    await saveProfile(state.me, { target: $('target').value || null });
    await changed();
  });
  $('remind-file').addEventListener('click', () => {
    download('pups-bedtime.ics', calendarFile(state.today, profile(state.me).target), 'text/calendar');
  });
  $('note-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = $('message').value.trim();
    if (!text) return;
    await sendNote(partner().id, state.me, text);
    $('message').value = '';
    $('note-status').textContent = `Left for ${partner().name}.`;
    await changed();
  });
  $('inbox-done').addEventListener('click', async () => {
    await readNote(state.me);
    await state.draw();
  });
}
