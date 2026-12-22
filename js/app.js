import { load, NAME_MAX, renamePup, saveEntry, saveMe, saveProfile, setSleeping } from './db.js';
import { art, el } from './dom.js';
import { monthView, weekView } from './calendar.js';
import { checkInvite, keepSharing, setupKeep } from './keep.js';
import { drawBook, drawJar, drawRecap, openOwnBook, setupProgress } from './progress.js';
import { celebrate, clearTonight, clock, drawTonight, freshItems, morningAfter, say, setupTonight, sleepingSince } from './tonight.js';
import { PREVIEW_BOX, SHELVES, SLOTS, WARDROBE } from './wardrobe.js';
import {
  addDays, dayMinutes, formatMinutes, isoDate, nightMinutes, ON_TIME_STARS, onTime, parseDate, problemWith, starsFor, totalStars,
} from './sleep.js';
import { $, changed, find, MOODS, profile, removeNight, state, toast } from './state.js';

const { today } = state;
const TABS = ['tonight', 'sleep', 'jar', 'dreams', 'more'];
let selected = today;
let view = 'week';
let weekEnd = today;
let month = `${today.slice(0, 8)}01`;
let stages; // 3D pups by profile id, once loaded
let flatOnly = false; // 3D couldn't run, so use the flat drawings
let shown = ''; // which saved entry the form was filled from
let shelf = 'All'; // which part of the wardrobe is showing
let shownFresh = ''; // the new wardrobe items already scrolled to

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
      ...wearing('back'), { id: `${p.pup}-body`, className: 'breathes' }, ...wearing('outfit'), ...wearing('feet'), ...wearing('blanket'),
      { id: `${p.pup}-head` }, { id: `${p.pup}-${awake ? 'awake' : 'asleep'}` },
      ...wearing('neck'), ...wearing('hat'), ...wearing('bed'), ...wearing('bedside'), ...wearing('overhead'),
    ], label) : el('div', { className: 'stage waiting' }, 'z z z'));
    return el('figure', { className: awake ? 'pup awake' : 'pup asleep' }, picture,
      el('figcaption', {}, el('button', { type: 'button', className: 'rename', 'aria-label': `Rename ${p.name}`, onclick: () => openNames(p.id) }, p.name), status));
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
  $('wardrobe-hint').textContent = `Tap to dress ${mine.name}`;
  const scrolled = $('wardrobe').scrollLeft;
  const fresh = freshItems();
  if (fresh.length && shownFresh !== fresh.join()) shelf = 'All';
  const slots = SHELVES.find(([name]) => name === shelf)[1];
  $('shelves').replaceChildren(...SHELVES.map(([name], i) => el('button', {
    type: 'button', 'aria-pressed': String(name === shelf),
    onclick: () => {
      shelf = name;
      drawWardrobe(stars);
      $('wardrobe').scrollLeft = 0;
      $('shelves').children[i].focus({ preventScroll: true });
    },
  }, name)));
  $('wardrobe').replaceChildren(...WARDROBE.map((item) => {
    const locked = item.stars > stars;
    const worn = mine[item.type] === item.id;
    const isNew = !locked && !worn && fresh.includes(item.id);
    return el('button', {
      type: 'button', className: locked ? 'item locked' : isNew ? 'item fresh' : 'item', disabled: locked, 'aria-pressed': String(worn && !locked), hidden: !slots.includes(item.type),
      onclick: async () => {
        try {
          await saveProfile(state.me, { [item.type]: worn ? null : item.id });
          await changed();
          $('wardrobe').children[WARDROBE.indexOf(item)].focus({ preventScroll: true });
        } catch {
          $('wardrobe-hint').textContent = "That didn't save. Try again.";
        }
      },
    }, art(item.box ?? PREVIEW_BOX[item.type], [{ id: item.id }]), el('span', { className: 'item-name' }, item.name),
    el('span', { className: 'small' }, locked ? `${item.stars} stars` : worn ? 'Wearing' : isNew ? 'New!' : 'Unlocked'));
  }));
  $('wardrobe').scrollLeft = scrolled;
  // Bring something just unlocked into view, once.
  const first = $('wardrobe').querySelector('.fresh');
  if (first && shownFresh !== fresh.join()) {
    shownFresh = fresh.join();
    $('wardrobe').scrollLeft += first.getBoundingClientRect().left - $('wardrobe').getBoundingClientRect().left;
  }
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
  $('delete').hidden = !entry;
  $('status').textContent = '';
  drawTotal();
}

function showInLog(date) {
  showTab('sleep');
  $('date').value = date;
  fillForm();
  $('log').scrollIntoView();
  $('date').focus({ preventScroll: true });
}

function showTab(name) {
  for (const tab of TABS) $(`tab-${tab}`).hidden = tab !== name;
  for (const button of $('nav').querySelectorAll('button')) {
    if (button.value === name) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  }
  $('hello').hidden = $('pups').hidden = name !== 'tonight';
  window.scrollTo(0, 0);
}

// The pups' names in the page itself, and in the form that changes them.
function drawNames() {
  for (const { id, name } of state.data.profiles) {
    document.querySelector(`#who input[value=${id}] + span`).textContent = name;
    document.querySelector(`#whoami button[value=${id}]`).textContent = name;
    const input = $(`name-${id}`);
    // Leave a half-typed name alone when the other phone's changes arrive.
    if (input.value === input.defaultValue) input.value = name;
    input.defaultValue = name;
  }
}

function openNames(id) {
  showTab('more');
  $('names').scrollIntoView();
  $(`name-${id}`).focus({ preventScroll: true });
  $(`name-${id}`).select();
}

async function submitNames(event) {
  event.preventDefault();
  try {
    for (const { id } of state.data.profiles) {
      const input = $(`name-${id}`);
      if (input.value === input.defaultValue) continue;
      await renamePup(id, input.value);
      input.value = input.defaultValue; // saved, so drawing can show it as it was kept
    }
    await changed();
    $('names-status').textContent = `Say hello to ${state.data.profiles.map((p) => p.name).join(' and ')}.`;
  } catch {
    $('names-status').textContent = "That didn't save. Try again.";
  }
}

// One phone for two keeps the switch at hand. Once each has their own phone, it moves out of the way.
function placeSwitch() {
  const home = $(state.data.sync ? 'who-more' : 'who-top');
  const chooser = $('who');
  if (chooser.parentElement !== home) home.append(chooser);
  $('phone-card').hidden = !state.data.sync;
  $('who-top').hidden = Boolean(state.data.sync);
  for (const input of chooser.querySelectorAll('input')) input.checked = input.value === state.me;
}

async function draw() {
  state.data = await load();
  state.me = state.data.me;
  const stars = totalStars(state.data.entries);
  document.body.dataset.me = profile(state.me).pup;
  placeSwitch();
  drawNames();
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
    await celebrate(before);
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
  $('names').addEventListener('submit', submitNames);
  for (const input of $('names').querySelectorAll('input')) input.maxLength = NAME_MAX;
  $('log').addEventListener('input', (e) => (e.target.id === 'date' ? fillForm() : drawTotal()));
  $('earlier').addEventListener('click', () => move(-1));
  $('later').addEventListener('click', () => move(1));
  $('show-week').addEventListener('click', () => { view = 'week'; drawCalendar(); });
  $('show-month').addEventListener('click', () => { view = 'month'; drawCalendar(); });
  setupTonight({ showInLog });
  setupProgress();
  setupKeep();
  state.draw = draw;
  state.showTab = showTab;
  for (const button of $('nav').querySelectorAll('button')) button.addEventListener('click', () => showTab(button.value));
  $('delete').addEventListener('click', () => {
    clearTonight(); // its "stars dropped into the jar" may be about this night
    removeNight($('date').value);
  });
  // A home screen app can stay open for days: pick up the new date.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isoDate(new Date()) !== today) location.reload();
  });

  await draw();
  $('date').value = today;
  fillForm();
  for (const input of document.querySelectorAll('input[name=me]')) {
    input.addEventListener('change', async () => {
      await saveMe(input.value);
      clearTonight();
      openOwnBook();
      await draw();
      fillForm();
    });
  }
  showTab('tonight');
  $('app').hidden = $('nav').hidden = false;
  checkInvite();
  window.addEventListener('hashchange', checkInvite);
  keepSharing();
  navigator.storage?.persist?.(); // asks the browser not to clear entries when space runs low
  await loadStages();
  navigator.serviceWorker?.controller?.postMessage('refresh'); // only now, so an update can't swap files mid-load
}

// The phone keeps its own copy of the app (sw.js), so it opens at once and works with no signal.
// Not on localhost, where an old copy would get in the way of working on it.
function keepOffline() {
  if (!navigator.serviceWorker || location.hostname === 'localhost') return;
  navigator.serviceWorker.register('sw.js').catch((error) => console.warn('No offline copy.', error));
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data === 'updated') toast('The pups got an update.', 'Refresh', () => location.reload(), 0);
  });
}

keepOffline();
start().catch((error) => {
  console.error(error);
  $('hello').textContent = "The pups couldn't load. Refresh to try again.";
});
