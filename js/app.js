import { load, saveEntry, saveMe, saveProfile, setSleeping } from './db.js';
import { art, el } from './dom.js';
import { monthView, weekView } from './calendar.js';
import { checkInvite, keepSharing, setupKeep } from './keep.js';
import { drawBook, drawJar, drawRecap, setupProgress } from './progress.js';
import { clock, drawTonight, morningAfter, say, setupTonight, sleepingSince } from './tonight.js';
import { PREVIEW_BOX, SLOTS, WARDROBE } from './wardrobe.js';
import {
  addDays, dayMinutes, formatMinutes, isoDate, nightMinutes, ON_TIME_STARS, onTime, parseDate, problemWith, starsFor, totalStars,
} from './sleep.js';
import { $, changed, find, MOODS, profile, state } from './state.js';

const { today } = state;
let selected = today;
let view = 'week';
let weekEnd = today;
let month = `${today.slice(0, 8)}01`;
let stages; // 3D pups by profile id, once loaded
let flatOnly = false; // 3D couldn't run, so use the flat drawings
let shown = ''; // which saved entry the form was filled from

function drawPups(stars) {
  $('pups').replaceChildren(...state.data.profiles.map((p) => {
    const tucked = Boolean(sleepingSince(p.id));
    const awake = !tucked && Boolean(find(p.id, today));
    // An edited entry can lower the total, so only show what's still unlocked.
    const wearing = (type) => {
      const item = WARDROBE.find((w) => w.id === p[type]);
      return item && item.stars <= stars ? [{ id: item.id }] : [];
    };
    const status = tucked ? ' is tucked in' : awake ? ' is up!' : ' is still asleep';
    const label = p.name + status;
    const stage = stages?.[p.id];
    stage?.update({ awake, label, ...Object.fromEntries(SLOTS.map((slot) => [slot, wearing(slot)[0]?.id])) });
    const picture = stage?.canvas ?? (flatOnly ? art('0 10 250 205', [
      { id: `${p.pup}-body`, className: 'breathes' }, ...wearing('blanket'),
      { id: `${p.pup}-head` }, { id: `${p.pup}-${awake ? 'awake' : 'asleep'}` },
      ...wearing('hat'), ...wearing('bed'), ...wearing('bedside'), ...wearing('overhead'),
    ], label) : el('div', { className: 'stage waiting' }, 'z z z'));
    return el('figure', { className: awake ? 'pup awake' : 'pup asleep' }, picture,
      el('figcaption', {}, el('strong', {}, p.name), status));
  }));
  $('hello').textContent = sleepingSince(state.me)
    ? 'Sleep tight. Tap Good morning when you wake.' : 'Tap Goodnight when you turn in.';
}

function drawCalendar() {
  const shared = { today, selected, profiles: state.data.profiles, find, pick: (iso) => { selected = iso; drawCalendar(); } };
  const focused = document.activeElement?.getAttribute('aria-label');
  $('calendar').replaceChildren(view === 'week' ? weekView({ ...shared, end: weekEnd }) : monthView({ ...shared, month }));
  // Redrawing replaces the tapped button, so hand keyboard focus to its new copy.
  if (focused) [...$('calendar').querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === focused)?.focus();

  const short = { day: 'numeric', month: 'short' };
  $('range').textContent = view === 'month'
    ? parseDate(month).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
    : `${parseDate(addDays(weekEnd, -6)).toLocaleDateString(undefined, short)} to ${parseDate(weekEnd).toLocaleDateString(undefined, short)}`;
  $('later').disabled = view === 'week' ? weekEnd >= today : month.slice(0, 7) >= today.slice(0, 7);
  $('show-week').setAttribute('aria-pressed', String(view === 'week'));
  $('show-month').setAttribute('aria-pressed', String(view === 'month'));

  $('legend').replaceChildren(...state.data.profiles.map((p) => el('span', {}, el('span', { className: `dot ${p.pup}` }), p.name)));

  $('day').replaceChildren(
    el('h3', {}, parseDate(selected).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
    ...state.data.profiles.map((p) => {
      const entry = find(p.id, selected);
      const box = el('div', { className: `day-entry ${p.pup}` });
      if (!entry) {
        box.append(el('p', {}, el('strong', {}, p.name), ' has nothing logged.'));
      } else {
        const details = [];
        if (entry.bed) details.push(`${clock(entry.bed)} to ${clock(entry.wake)}`);
        if (onTime(entry)) details.push('on time');
        if (entry.nap) details.push(`${formatMinutes(entry.nap)} nap`);
        if (entry.mood) details.push(MOODS[entry.mood - 1].toLowerCase());
        box.append(el('p', {}, el('strong', {}, p.name), ` slept ${formatMinutes(dayMinutes(entry))}`),
          el('p', { className: 'small' }, details.join(', ')));
        if (entry.note) box.append(el('p', { className: 'note' }, entry.note));
      }
      if (p.id === state.me) {
        box.append(el('button', { type: 'button', className: 'quiet', onclick: () => showInLog(selected) },
          entry ? 'Edit mine' : 'Log this day'));
      }
      return box;
    }));
}

function drawWardrobe(stars) {
  const mine = profile(state.me);
  $('wardrobe-hint').textContent = `Tap to dress ${mine.name}. Swipe for more.`;
  const scrolled = $('wardrobe').scrollLeft;
  $('wardrobe').replaceChildren(...WARDROBE.map((item) => {
    const locked = item.stars > stars;
    const worn = mine[item.type] === item.id;
    return el('button', {
      type: 'button', className: locked ? 'item locked' : 'item', disabled: locked, 'aria-pressed': String(worn && !locked),
      onclick: async () => {
        try {
          await saveProfile(state.me, { [item.type]: worn ? null : item.id });
          await changed();
          $('wardrobe').children[WARDROBE.indexOf(item)].focus({ preventScroll: true });
        } catch {
          $('wardrobe-hint').textContent = "That didn't save. Try again.";
        }
      },
    }, art(PREVIEW_BOX[item.type], [{ id: item.id }]), el('span', { className: 'item-name' }, item.name),
    el('span', { className: 'small' }, locked ? `${item.stars} stars` : worn ? 'Wearing' : 'Unlocked'));
  }));
  $('wardrobe').scrollLeft = scrolled;
}

// The bedtime goal a night is measured against: the one it was first logged with.
const targetFor = (date) => {
  const old = find(state.me, date);
  return old?.bed ? old.target : profile(state.me).target ?? null;
};

function readForm() {
  const napOnly = $('nap-only').checked;
  const date = $('date').value;
  return {
    user: state.me,
    date,
    bed: napOnly ? null : $('bed').value || null,
    wake: napOnly ? null : $('wake').value || null,
    nap: Number($('nap').value),
    mood: Number(document.querySelector('input[name=mood]:checked')?.value) || null,
    note: $('note').value.trim(),
    target: targetFor(date),
  };
}

function drawTotal() {
  const entry = readForm();
  $('times').hidden = $('nap-only').checked;
  $('nap-value').textContent = entry.nap ? formatMinutes(entry.nap) : 'None';
  $('note-left').textContent = `${200 - $('note').value.length} left`;
  const problem = problemWith(entry, today);
  const stars = starsFor(entry);
  $('total').textContent = problem || `${formatMinutes(nightMinutes(entry) + entry.nap)}, worth ${stars} ${stars === 1 ? 'star' : 'stars'}`
    + (onTime(entry) ? ` (${ON_TIME_STARS} for bedtime)` : '');
  $('total').classList.toggle('problem', Boolean(problem));
  return problem;
}

const formKey = () => `${state.me}|${$('date').value}|${find(state.me, $('date').value)?.at}`;

function fillForm(start = {}) {
  const entry = find(state.me, $('date').value);
  shown = formKey();
  $('bed').value = start.bed || entry?.bed || '23:00';
  $('wake').value = entry?.wake || '07:00';
  $('nap-only').checked = Boolean(entry && !entry.bed && !start.bed);
  $('nap').value = entry?.nap || 0;
  $('note').value = entry?.note || '';
  for (const input of document.querySelectorAll('input[name=mood]')) input.checked = Number(input.value) === entry?.mood;
  $('save').textContent = entry ? 'Save changes' : 'Tuck it in';
  $('status').textContent = '';
  drawTotal();
}

function showInLog(date, start = {}, jump = true) {
  $('date').value = date;
  fillForm(start);
  if (!jump) return;
  $('log').scrollIntoView();
  $('date').focus({ preventScroll: true });
}

async function draw() {
  state.data = await load();
  state.me = state.data.me;
  const stars = totalStars(state.data.entries);
  document.body.dataset.me = profile(state.me).pup;
  drawPups(stars);
  drawTonight();
  drawJar(stars);
  drawCalendar();
  drawRecap();
  drawBook();
  drawWardrobe(stars);
  state.showSync();
  // Good morning, a backup or the other phone changed the entry in the form: don't let Save put the old one back.
  if ($('date').value && formKey() !== shown) fillForm();
}

async function submit(event) {
  event.preventDefault();
  if (drawTotal()) return;
  const entry = readForm();
  const before = totalStars(state.data.entries);
  $('save').disabled = true;
  try {
    await saveEntry(entry);
    // Logged by hand what the Goodnight button was still timing.
    const since = sleepingSince(state.me);
    if (entry.bed && since && morningAfter(since) === entry.date) await setSleeping(state.me, null);
    say('');
    selected = entry.date;
    await changed();
    fillForm();
    const after = totalStars(state.data.entries);
    const fresh = WARDROBE.filter((w) => w.stars > before && w.stars <= after).map((w) => w.name.toLowerCase());
    const gained = after - before;
    $('status').textContent = (gained > 0 ? `Tucked in! ${gained} more ${gained === 1 ? 'star' : 'stars'} in the jar.` : 'Saved.')
      + (fresh.length ? ` New in the wardrobe: ${fresh.join(', ')}.` : '');
    if (gained > 0) $('jar').querySelector('.top-star')?.classList.add('drops');
  } catch {
    $('status').textContent = "That didn't save. What you entered is still here, so try again.";
  } finally {
    $('save').disabled = false;
  }
}

function move(direction) {
  if (view === 'week') {
    weekEnd = addDays(weekEnd, direction * 7);
    if (weekEnd > today) weekEnd = today;
  } else {
    const d = parseDate(month);
    d.setMonth(d.getMonth() + direction);
    month = isoDate(d);
  }
  drawCalendar();
}

// If 3D can't load, the flat drawings stand in.
async function loadStages() {
  try {
    const { makeStage } = await import('./pups3d.js');
    stages = Object.fromEntries(await Promise.all(state.data.profiles.map(async (p) => [p.id, await makeStage(p.pup)])));
  } catch (error) {
    console.warn('Showing flat pups instead of 3D ones.', error);
    stages = undefined;
    flatOnly = true;
  }
  drawPups(totalStars(state.data.entries));
}

async function start() {
  const files = ['biscuit', 'plum', 'wardrobe', 'moods', 'jar', 'dreams'];
  const drawings = await Promise.all(files.map(async (name) => {
    const response = await fetch(`art/${name}.svg`);
    if (!response.ok) throw new Error(`art/${name}.svg: ${response.status}`);
    return response.text();
  }));
  $('drawings').innerHTML = drawings.join('');

  $('moods').append(...MOODS.map((name, i) => el('label', {},
    el('input', { type: 'radio', name: 'mood', value: String(i + 1) }), art('0 0 64 64', [{ id: `mood-${i + 1}` }]), el('span', {}, name))));

  $('date').max = today;
  $('log').addEventListener('submit', submit);
  $('log').addEventListener('input', (e) => (e.target.id === 'date' ? fillForm() : drawTotal()));
  $('earlier').addEventListener('click', () => move(-1));
  $('later').addEventListener('click', () => move(1));
  $('show-week').addEventListener('click', () => { view = 'week'; drawCalendar(); });
  $('show-month').addEventListener('click', () => { view = 'month'; drawCalendar(); });
  setupTonight({ showInLog });
  setupProgress();
  setupKeep();
  state.draw = draw;
  // A home screen app can stay open for days: pick up the new date.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isoDate(new Date()) !== today) location.reload();
  });

  await draw();
  $('date').value = today;
  fillForm();
  for (const input of document.querySelectorAll('input[name=me]')) {
    input.checked = input.value === state.me;
    input.addEventListener('change', async () => {
      await saveMe(input.value);
      say('');
      $('note-status').textContent = '';
      await draw();
      fillForm();
    });
  }
  $('app').hidden = false;
  checkInvite();
  window.addEventListener('hashchange', checkInvite);
  keepSharing();
  loadStages();
  navigator.storage?.persist?.(); // asks the browser not to clear entries when space runs low
}

start().catch((error) => {
  console.error(error);
  $('hello').textContent = "The pups couldn't load. Refresh to try again.";
});
