// The Goodnight and Good morning buttons, last night's times, the bedtime goal and the notes between pups.
import { load, readNote, saveEntry, saveProfile, sendNote, setSleeping } from './db.js';
import { badges } from './badges.js';
import { stopBreathing } from './drift.js';
import { dreams, postcard } from './dreams.js';
import { art, el } from './dom.js';
import { openCard } from './postcards.js';
import { dropStar } from './progress.js';
import { calendarFile, download, googleLink } from './reminder.js';
import {
  addDays, dayMinutes, formatMinutes, GOAL_WINDOW, isoDate, MAX_NAP, MAX_NIGHT, nightMinutes, ON_TIME_STARS, problemWith, starsFor, TAGS, totalStars,
} from './sleep.js';
import { $, changed, clock, find, MOODS, partner, profile, removeNight, state } from './state.js';
import { stop as stopSound } from './sounds.js';
import { WARDROBE } from './wardrobe.js';

const TOO_SHORT = 30;
const FORGOTTEN = 24 * 3600000; // a Goodnight this old was never followed up
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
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
let news = null; // stars and wardrobe items the last save brought in
let fixing = null; // the date whose times are open for correction
let openLog; // app.js: show a date in the log form
export const say = (text) => { message = text; };
export const freshNews = () => Boolean(news);
export const freshItems = () => news?.fresh.map((item) => item.id) ?? [];

// An app left open overnight reloads for the new day. Good morning's news has to survive that.
function newDay() {
  if (news) sessionStorage.setItem('pups-news', JSON.stringify({ me: state.me, news }));
  location.reload();
}
export function keptNews() {
  const kept = JSON.parse(sessionStorage.getItem('pups-news'));
  sessionStorage.removeItem('pups-news');
  if (!kept || kept.me !== state.me) return;
  news = kept.news;
  if (news.gained) dropStar();
}

// Forget what was about the last pup.
export function clearTonight() {
  message = '';
  news = null;
  fixing = null;
  $('note-status').textContent = '';
  for (const box of document.querySelectorAll('#morning-tags input')) box.checked = false;
}

// Call after saving, with the jar's total from before. (state.data still holds the log as it was.)
export async function celebrate(before) {
  const { entries } = await load();
  const after = totalStars(entries);
  const had = badges(state.data.entries, state.today).filter((b) => b.won).map((b) => b.id);
  const earned = badges(entries, state.today).filter((b) => b.won && !had.includes(b.id));
  if (after <= before && !earned.length) return;
  news = { gained: Math.max(0, after - before), fresh: WARDROBE.filter((w) => w.stars > before && w.stars <= after), badges: earned };
  if (after > before) dropStar();
  setTimeout(() => state.stage(state.me)?.cheer(), 400); // once the pup is drawn awake
}

async function save(entry) {
  const before = totalStars(state.data.entries);
  await saveEntry(entry);
  await celebrate(before);
}

async function goodnight() {
  clearTonight();
  window.scrollTo({ top: 0, behavior: 'smooth' }); // to watch the lights go out
  await setSleeping(state.me, new Date().toISOString());
  await changed();
}

function openFix(date, start = {}, why = '') {
  const entry = find(state.me, date);
  fixing = date;
  $('fix-why').textContent = why;
  $('fix-bed').value = start.bed ?? entry?.bed ?? '';
  $('fix-wake').value = start.wake ?? entry?.wake ?? '';
  $('fix-problem').textContent = '';
  $('fix-delete').hidden = !entry;
}

// The night as the Fix form has it. Everything else about the day stays.
function fixed() {
  const entry = find(state.me, fixing);
  return {
    ...(entry ?? { user: state.me, date: fixing, nap: 0, mood: null, note: '', tags: null }),
    bed: $('fix-bed').value || null,
    wake: $('fix-wake').value || null,
    target: entry?.bed ? entry.target : profile(state.me).target ?? null,
  };
}

async function goodMorning() {
  const { me } = state;
  const start = new Date(sleepingSince(me));
  const now = new Date();
  const length = Math.round((now - start) / 60000);
  news = null;
  stopSound();
  stopBreathing();
  if (length > MAX_NIGHT) {
    // Probably forgot to tap. Keep the bedtime until a wake time is saved.
    say('');
    openFix(isoDate(now), { bed: hhmm(start), wake: '' }, "It's been over 14 hours. When did you wake up?");
    await state.draw();
    $('fix-wake').focus();
    return;
  }
  await setSleeping(me, null);
  if (length < TOO_SHORT) {
    say(`That was only ${formatMinutes(Math.max(0, length))}, so nothing was saved.`);
  } else {
    const date = isoDate(now);
    const old = find(me, date);
    // A short sleep in the daytime, or on a day that already has its night, is a nap.
    const daytime = start.getHours() >= 9 && start.getHours() < 20;
    const nap = length <= MAX_NAP && (daytime || Boolean(old?.bed));
    const minutes = Math.round(length / 15) * 15;
    const kept = { user: me, date, mood: old?.mood ?? null, note: old?.note || '', tags: old?.tags ?? null };
    say(nap ? `Saved a ${formatMinutes(minutes)} nap.` : '');
    await save(nap
      ? { ...kept, bed: old?.bed ?? null, wake: old?.wake ?? null, nap: Math.min(MAX_NAP, (old?.nap || 0) + minutes), target: old?.target ?? null }
      : { ...kept, bed: hhmm(start), wake: hhmm(now), nap: old?.nap || 0, target: old?.bed ? old.target : profile(me).target ?? null });
  }
  await changed();
}

function drawNews() {
  $('news').hidden = !news;
  if (!news) return;
  const names = news.fresh.map((item) => item.name.toLowerCase()).join(', ');
  // Rebuilt only when it changes, so the star falls once and not on every redraw.
  const medals = news.badges.map((badge) => badge.name).join(', ');
  const key = `${news.gained}|${names}|${medals}`;
  if ($('news').dataset.key === key) return;
  $('news').dataset.key = key;
  $('news').replaceChildren(art('-14 -14 28 28', [{ id: 'star' }]), el('p', {},
    news.gained ? `${news.gained} ${news.gained === 1 ? 'star' : 'stars'} dropped into the jar.` : '',
    ...(medals ? [el('strong', {}, ` New ${news.badges.length === 1 ? 'badge' : 'badges'}: ${medals}!`)] : []),
    ...(names ? [el('strong', {}, ` New in the wardrobe: ${names}!`)] : [])));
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
  $('owner').hidden = !data.sync;
  $('owner-name').textContent = profile(me).name;

  // A night deleted on the other phone while it was being fixed here.
  if (fixing && !find(me, fixing) && !$('fix-delete').hidden) fixing = null;
  $('fix').hidden = !fixing;

  const stars = morning ? starsFor(entry) : 0;
  const nap = !since && entry && !entry.bed;
  $('morning').textContent = message || (morning
    ? `${clock(entry.bed)} to ${clock(entry.wake)}\n${formatMinutes(dayMinutes(entry))} last night${entry.nap ? ' with nap' : ''}, ${stars} ${stars === 1 ? 'star' : 'stars'}.`
    : nap ? `Today: ${formatMinutes(entry.nap)} nap.` : '');
  $('fix-open').hidden = Boolean(fixing) || !(morning || nap);
  $('last').hidden = !$('morning').textContent;
  drawNews();
  $('morning-moods').hidden = !morning || Boolean(entry.mood);
  $('morning-tags').hidden = !morning || !entry.mood || Boolean(entry.tags);
  $('wardrobe-card').hidden = Boolean(since);
  const card = morning && dreams(data.entries, me).find((c) => c.entry.date === today);
  $('reveal').replaceChildren(...(card ? [postcard(card, profile(me), openCard)] : []));
  // Offered until today has its night, so they don't crowd the morning.
  $('forgot').hidden = Boolean(entry?.bed);
  $('goal-link').hidden = Boolean(entry?.bed) || Boolean(profile(me).target);
  $('links').hidden = $('forgot').hidden;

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
  $('morning-tags').querySelector('.chips').append(...TAGS.map(([id, name]) => el('label', {}, el('input', { type: 'checkbox', value: id }), el('span', {}, name))));
  $('tags-done').addEventListener('click', async () => {
    const tags = [...document.querySelectorAll('#morning-tags input:checked')].map((box) => box.value);
    await saveEntry({ ...find(state.me, state.today), tags });
    await changed();
  });
  $('sleep-button').addEventListener('click', async () => {
    $('sleep-button').disabled = true; // a double tap would undo itself
    try {
      await (sleepingSince(state.me) ? goodMorning() : goodnight());
      // Left open overnight: start the new day fresh.
      if (!fixing && isoDate(new Date()) !== state.today) newDay();
    } catch {
      $('morning').textContent = "That didn't save. Try again.";
      $('last').hidden = false;
    }
    setTimeout(() => { $('sleep-button').disabled = false; }, 600);
  });
  $('sleep-cancel').addEventListener('click', async () => {
    await setSleeping(state.me, null);
    clearTonight();
    await changed();
  });

  $('fix-open').addEventListener('click', async () => {
    // A day with only a nap has no times to correct here.
    if (!find(state.me, state.today)?.bed) return openLog(state.today);
    say('');
    openFix(state.today);
    await state.draw();
    $('fix-bed').focus();
  });
  $('fix').addEventListener('submit', async (event) => {
    event.preventDefault();
    const entry = fixed();
    const problem = problemWith(entry, isoDate(new Date()))
      || (entry.bed && nightMinutes(entry) ? '' : 'Add both a bedtime and a wake time.');
    $('fix-problem').textContent = problem;
    if (problem) return;
    try {
      const since = sleepingSince(state.me);
      await save(entry);
      if (since && morningAfter(since) <= entry.date) await setSleeping(state.me, null);
      fixing = null;
      say('');
      await changed();
      if (isoDate(new Date()) !== state.today) newDay();
    } catch {
      $('fix-problem').textContent = "That didn't save. Try again.";
    }
  });
  $('fix-cancel').addEventListener('click', async () => {
    fixing = null;
    await state.draw();
  });
  $('fix-delete').addEventListener('click', async () => {
    const date = fixing;
    clearTonight();
    await removeNight(date);
  });
  $('forgot').addEventListener('click', () => openLog(state.today));
  $('goal-link').addEventListener('click', () => {
    state.showTab('more');
    $('target').focus();
  });
  $('owner-change').addEventListener('click', () => {
    state.showTab('more');
    $('phone-card').scrollIntoView();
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
