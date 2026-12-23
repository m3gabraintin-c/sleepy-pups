// The Goodnight and Good morning buttons, last night's times, the bedtime goal and the notes between pups.
import { deleteEntry, load, readNote, saveEntry, saveProfile, sendNote, setSleeping } from './db.js';
import { badges } from './badges.js';
import { stopBreathing } from './drift.js';
import { dreams, postcard } from './dreams.js';
import { art, el } from './dom.js';
import { openCard } from './postcards.js';
import { dropStar } from './progress.js';
import { calendarFile, download, googleLink } from './reminder.js';
import {
  dayMinutes, formatMinutes, GOAL_WINDOW, isoDate, MAX_NIGHT, morningAfter, nightMinutes, nightSpan, ON_TIME_STARS, parseDate, problemWith, starsFor, TAGS, totalStars, wakeUp,
} from './sleep.js';
import { $, changed, clock, find, MOODS, partner, profile, removeNight, state } from './state.js';
import { stop as stopSound } from './sounds.js';
import { evening } from './theme.js';
import { WARDROBE } from './wardrobe.js';

const RECAP = 8 * 3600000; // how long after waking the morning's news and questions stay up
const pad = (n) => String(n).padStart(2, '0');
const hhmm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const sleepingSince = (id) => {
  const since = state.data.sleeping[id]?.since;
  return since && Date.now() - Date.parse(since) <= MAX_NIGHT * 60000 ? since : null;
};
// A Goodnight from longer ago than anyone sleeps: nobody tapped Good morning.
const forgotten = (id) => {
  const since = state.data.sleeping[id]?.since;
  return since && !sleepingSince(id) ? since : null;
};

let message = ''; // something to say until the next tap
let news = null; // stars and wardrobe items the last save brought in
let fixing = null; // the date whose times are open for correction
let undo = null; // how things were before Good morning, to go back to sleep
let asking = false; // checking that a tap in the small hours was meant
let openLog; // app.js: show a date in the log form
export const say = (text) => { message = text; };
export const freshNews = () => Boolean(news);
export const freshItems = () => news?.fresh.map((item) => item.id) ?? [];

// Forget what was about the last pup.
export function clearTonight() {
  message = '';
  news = undo = null;
  asking = false;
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
  state.rollDay();
  await setSleeping(state.me, new Date().toISOString());
  await changed();
}

// Still the middle of the night, when a tap on Good morning is probably a stray one.
function isEarly(since) {
  const [start, now] = [new Date(since), new Date()];
  const nap = start.getHours() >= 9 && start.getHours() < 20;
  return !nap && now - start >= 30 * 60000 && (now.getHours() >= 20 || now.getHours() < 5);
}

function openFix(date, start = {}, why = '') {
  const entry = find(state.me, date);
  fixing = date;
  $('fix-why').textContent = why;
  $('fix-bed').value = start.bed ?? entry?.bed ?? '';
  $('fix-wake').value = start.wake ?? entry?.wake ?? '';
  $('fix-problem').textContent = '';
  $('fix-delete').hidden = !entry || Boolean(forgotten(state.me));
  $('fix-cancel').textContent = forgotten(state.me) ? 'Skip' : 'Cancel';
}

// The night as the Fix form has it. Everything else about the day stays.
function fixed() {
  const entry = find(state.me, fixing);
  return {
    ...(entry ?? { user: state.me, date: fixing, nap: 0, mood: null, note: '', tags: null }),
    bed: $('fix-bed').value || null,
    wake: $('fix-wake').value || null,
    awake: $('fix-bed').value === entry?.bed && $('fix-wake').value === entry?.wake ? entry.awake || 0 : 0,
    target: entry?.bed ? entry.target : profile(state.me).target ?? null,
  };
}

async function goodMorning() {
  const { me } = state;
  const start = new Date(sleepingSince(me));
  const found = wakeUp({ user: me, start, now: new Date(), entries: state.data.entries, target: profile(me).target ?? null });
  clearTonight();
  stopSound();
  stopBreathing();
  state.rollDay();
  await setSleeping(me, null);
  const { entry } = found;
  undo = { since: start.toISOString(), date: entry?.date, before: entry && find(me, entry.date) };
  if (entry) {
    await save(entry);
  }
  say({
    short: `That was only ${formatMinutes(found.length ?? 0)}, so nothing was saved.`,
    nap: `Saved a ${formatMinutes(found.minutes ?? 0)} nap.`,
    kept: 'You already have a night saved for this morning, so it was left as it is.',
    joined: entry && `Added to your night: ${clock(entry.bed)} to ${clock(entry.wake)}, ${formatMinutes(nightMinutes(entry))} asleep${found.up ? ` and ${formatMinutes(entry.awake)} up` : ''}.`,
    // Up again before midnight, so there's no morning to show it on yet.
    night: entry?.date > state.today ? `Saved ${formatMinutes(nightMinutes(entry))} so far tonight. Tap Goodnight when you go back, and it carries on.` : '',
  }[found.kind]);
  await changed();
}

// Good morning was a mistake: put the log back and carry on from the same bedtime.
async function backToSleep() {
  const { since, date, before } = undo;
  clearTonight();
  if (before) await saveEntry(before);
  else if (date) await deleteEntry(state.me, date);
  await setSleeping(state.me, since);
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
  const last = !since && entry?.bed;
  // The morning's news and questions go once the day is well under way, so bedtime stays clear.
  const woke = parseDate(today);
  if (last) woke.setHours(...entry.wake.split(':').map(Number));
  const morning = last && Date.now() - woke < RECAP;
  document.body.classList.toggle('night', Boolean(since));
  document.body.classList.toggle('evening', evening());

  const early = Boolean(since) && isEarly(since);
  if (!early) asking = false;
  $('sleep-button').textContent = !since ? 'Goodnight' : early ? "I'm up" : 'Good morning';
  $('sleep-button').classList.toggle('faint', early);
  $('sleep-button').hidden = asking;
  $('sleep-sure').hidden = !asking;
  $('sleep-since').hidden = !since;
  $('sleep-cancel').hidden = !since || Date.now() - Date.parse(since) > 30 * 60000;
  $('tuck-other').hidden = !since || Boolean(data.sync) || Boolean(sleepingSince(partner().id));
  $('tuck-other').textContent = `Tuck in ${partner().name} too`;
  $('sleep-undo').hidden = !undo || Boolean(since);
  const lost = forgotten(me);
  if (lost && !fixing) {
    const start = new Date(lost);
    openFix(morningAfter(start), { bed: hhmm(start), wake: '' },
      `You were tucked in at ${clock(hhmm(start))} on ${start.toLocaleDateString(undefined, { weekday: 'long' })}. When did you wake up?`);
  }
  if (since) $('sleep-since').textContent = `Tucked in at ${clock(hhmm(new Date(since)))}.`;
  $('owner').hidden = !data.sync;
  $('owner-name').textContent = profile(me).name;

  // A night deleted on the other phone while it was being fixed here.
  if (fixing && !find(me, fixing) && !$('fix-delete').hidden) fixing = null;
  $('fix').hidden = !fixing;

  const stars = last ? starsFor(entry) : 0;
  const nap = !since && entry && !entry.bed;
  const up = entry?.awake ? `, ${formatMinutes(entry.awake)} up` : '';
  $('morning').textContent = message || (last && !morning ? `Last night: ${formatMinutes(nightMinutes(entry))}` : morning
    ? `${clock(entry.bed)} to ${clock(entry.wake)}${up}\n${formatMinutes(dayMinutes(entry))} last night${entry.nap ? ' with nap' : ''}, ${stars} ${stars === 1 ? 'star' : 'stars'}.`
    : nap ? `Today: ${formatMinutes(entry.nap)} nap.` : '');
  $('fix-open').hidden = Boolean(fixing) || !(last || nap);
  $('last').hidden = !$('morning').textContent;
  drawNews();
  $('morning-moods').hidden = !morning || Boolean(entry.mood);
  $('morning-tags').hidden = !morning || !entry.mood || Boolean(entry.tags);
  $('wardrobe-card').hidden = Boolean(since);
  const card = morning && dreams(data.entries, me).find((c) => c.entry.date === today);
  // Only when it changes, so the half-minute redraw leaves it alone.
  const shows = card ? [me, profile(me).name, card.entry.at].join() : '';
  if ($('reveal').dataset.key !== shows) {
    $('reveal').dataset.key = shows;
    $('reveal').replaceChildren(...(card ? [postcard(card, profile(me), openCard)] : []));
  }
  // Offered until today has its night, so they don't crowd the morning.
  $('forgot').hidden = Boolean(entry?.bed);
  $('goal-link').hidden = Boolean(entry?.bed) || Boolean(profile(me).target);
  $('links').hidden = $('forgot').hidden || Boolean(since);
  $('note-card').hidden = Boolean(since);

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
      const since = sleepingSince(state.me);
      if (since && isEarly(since)) {
        asking = true;
        drawTonight();
        $('sleep-no').focus({ preventScroll: true });
      } else await (since ? goodMorning() : goodnight());
    } catch {
      $('morning').textContent = "That didn't save. Try again.";
      $('last').hidden = false;
    }
    setTimeout(() => { $('sleep-button').disabled = false; }, 600);
  });
  $('sleep-yes').addEventListener('click', goodMorning);
  $('sleep-no').addEventListener('click', () => {
    asking = false;
    drawTonight();
  });
  $('sleep-undo').addEventListener('click', backToSleep);
  $('tuck-other').addEventListener('click', async () => {
    await setSleeping(partner().id, new Date().toISOString());
    await changed();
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
      const since = state.data.sleeping[state.me]?.since;
      let kept = entry;
      if (forgotten(state.me) && entry.bed === hhmm(new Date(since))) {
        // The missing half of a night, perhaps, so it's added the way Good morning would have.
        const [start, woke] = [new Date(since), new Date(since)];
        woke.setMinutes(woke.getMinutes() + nightSpan(entry));
        kept = wakeUp({ user: state.me, start, now: woke, entries: state.data.entries, target: entry.target }).entry;
      }
      if (kept) await save(kept);
      if (since && morningAfter(new Date(since)) <= entry.date) await setSleeping(state.me, null);
      fixing = null;
      say('');
      await changed();
    } catch {
      $('fix-problem').textContent = "That didn't save. Try again.";
    }
  });
  $('fix-cancel').addEventListener('click', async () => {
    fixing = null;
    if (forgotten(state.me)) await setSleeping(state.me, null);
    await changed();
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
