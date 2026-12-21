import { load, saveEntry, saveMe, saveOutfit } from './db.js';
import { art, el } from './dom.js';
import { monthView, weekView } from './calendar.js';
import { PREVIEW_BOX, SLOTS, WARDROBE } from './wardrobe.js';
import {
  addDays, dayMinutes, formatMinutes, isoDate, nightMinutes, parseDate, problemWith, starsFor, totalStars,
} from './sleep.js';

const $ = (id) => document.getElementById(id);
const MOODS = ['Wiped out', 'Sleepy', 'Good', 'Sparkling'];
const JAR_SLOTS = [[30, 126], [54, 128], [78, 127], [94, 112], [42, 108], [67, 107], [28, 90], [52, 88], [77, 87], [94, 74], [40, 69], [66, 66]];

const today = isoDate(new Date());
let data;
let me;
let selected = today;
let view = 'week';
let weekEnd = today;
let month = `${today.slice(0, 8)}01`;
let stages; // 3D pups by profile id, once loaded

const find = (user, date) => data.entries.find((e) => e.user === user && e.date === date);
const profile = (id) => data.profiles.find((p) => p.id === id);
const clock = (time) => {
  const [h, m] = time.split(':').map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
};

function drawPups(stars) {
  $('pups').replaceChildren(...data.profiles.map((p) => {
    const awake = Boolean(find(p.id, today));
    // An edited entry can lower the total, so only show what's still unlocked.
    const wearing = (type) => {
      const item = WARDROBE.find((w) => w.id === p[type]);
      return item && item.stars <= stars ? [{ id: item.id }] : [];
    };
    const label = `${p.name} is ${awake ? 'awake' : 'asleep'}`;
    const stage = stages?.[p.id];
    stage?.update({ awake, label, ...Object.fromEntries(SLOTS.map((slot) => [slot, wearing(slot)[0]?.id])) });
    const picture = stage?.canvas ?? art('0 10 250 205', [
      { id: `${p.pup}-body`, className: 'breathes' }, ...wearing('blanket'),
      { id: `${p.pup}-head` }, { id: `${p.pup}-${awake ? 'awake' : 'asleep'}` },
      ...wearing('hat'), ...wearing('bed'), ...wearing('bedside'), ...wearing('overhead'),
    ], label);
    return el('figure', { className: awake ? 'pup awake' : 'pup asleep' }, picture,
      el('figcaption', {}, el('strong', {}, p.name), awake ? ' is up!' : ' is still asleep'));
  }));
}

function drawJar(stars) {
  const next = WARDROBE.find((w) => w.stars > stars);
  const last = WARDROBE.filter((w) => w.stars <= stars).pop();
  const from = last ? last.stars : 0;
  const share = next ? (stars - from) / (next.stars - from) : 1;
  const shown = stars ? Math.max(1, Math.round(share * JAR_SLOTS.length)) : 0;
  $('jar').replaceChildren(art('0 0 120 150', [
    { id: 'jar-back' },
    ...JAR_SLOTS.slice(0, shown).map(([x, y], i) => ({ id: 'star', x, y, className: i === shown - 1 ? 'top-star' : '' })),
    { id: 'jar-front' },
  ]));
  $('star-count').textContent = `${stars} stars`;
  $('star-next').textContent = next
    ? `${next.stars - stars} more until the ${next.name.toLowerCase()}.`
    : "You've unlocked everything. Sleepy legends.";
}

function drawCalendar() {
  const shared = { today, selected, profiles: data.profiles, find, pick: (iso) => { selected = iso; drawCalendar(); } };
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

  $('legend').replaceChildren(...data.profiles.map((p) => el('span', {}, el('span', { className: `dot ${p.pup}` }), p.name)));

  $('day').replaceChildren(
    el('h3', {}, parseDate(selected).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })),
    ...data.profiles.map((p) => {
      const entry = find(p.id, selected);
      const box = el('div', { className: `day-entry ${p.pup}` });
      if (!entry) {
        box.append(el('p', {}, el('strong', {}, p.name), ' has nothing logged.'));
      } else {
        const details = [];
        if (entry.bed) details.push(`${clock(entry.bed)} to ${clock(entry.wake)}`);
        if (entry.nap) details.push(`${formatMinutes(entry.nap)} nap`);
        if (entry.mood) details.push(MOODS[entry.mood - 1].toLowerCase());
        box.append(el('p', {}, el('strong', {}, p.name), ` slept ${formatMinutes(dayMinutes(entry))}`),
          el('p', { className: 'small' }, details.join(', ')));
        if (entry.note) box.append(el('p', { className: 'note' }, entry.note));
      }
      if (p.id === me) {
        box.append(el('button', {
          type: 'button', className: 'quiet',
          onclick: () => { $('date').value = selected; fillForm(); $('log').scrollIntoView(); $('date').focus({ preventScroll: true }); },
        }, entry ? 'Edit mine' : 'Log this day'));
      }
      return box;
    }));
}

function drawWardrobe(stars) {
  const mine = profile(me);
  $('wardrobe-hint').textContent = 'Tap something to put it on your pup. Tap again to take it off.';
  $('wardrobe').replaceChildren(...WARDROBE.map((item) => {
    const locked = item.stars > stars;
    const worn = mine[item.type] === item.id;
    return el('button', {
      type: 'button', className: locked ? 'item locked' : 'item', disabled: locked, 'aria-pressed': String(worn && !locked),
      onclick: async () => {
        try {
          await saveOutfit(me, item.type, worn ? null : item.id);
          await refresh();
          $('wardrobe').children[WARDROBE.indexOf(item)].focus({ preventScroll: true });
        } catch {
          $('wardrobe-hint').textContent = "That didn't save. Try again.";
        }
      },
    }, art(PREVIEW_BOX[item.type], [{ id: item.id }]), el('span', { className: 'item-name' }, item.name),
    el('span', { className: 'small' }, locked ? `${item.stars} stars` : worn ? 'Wearing' : 'Unlocked'));
  }));
}

function readForm() {
  const napOnly = $('nap-only').checked;
  return {
    user: me,
    date: $('date').value,
    bed: napOnly ? null : $('bed').value || null,
    wake: napOnly ? null : $('wake').value || null,
    nap: Number($('nap').value),
    mood: Number(document.querySelector('input[name=mood]:checked')?.value) || null,
    note: $('note').value.trim(),
  };
}

function drawTotal() {
  const entry = readForm();
  $('times').hidden = $('nap-only').checked;
  $('nap-value').textContent = entry.nap ? formatMinutes(entry.nap) : 'None';
  $('note-left').textContent = `${200 - $('note').value.length} left`;
  const problem = problemWith(entry, today);
  $('total').textContent = problem || `${formatMinutes(nightMinutes(entry) + entry.nap)}, worth ${starsFor(entry)} ${starsFor(entry) === 1 ? 'star' : 'stars'}`;
  $('total').classList.toggle('problem', Boolean(problem));
  return problem;
}

function fillForm() {
  const entry = find(me, $('date').value);
  $('bed').value = entry?.bed || '23:00';
  $('wake').value = entry?.wake || '07:00';
  $('nap-only').checked = Boolean(entry && !entry.bed);
  $('nap').value = entry?.nap || 0;
  $('note').value = entry?.note || '';
  for (const input of document.querySelectorAll('input[name=mood]')) input.checked = Number(input.value) === entry?.mood;
  $('save').textContent = entry ? 'Save changes' : 'Tuck it in';
  $('status').textContent = '';
  drawTotal();
}

async function refresh() {
  data = await load();
  me = data.me;
  const stars = totalStars(data.entries);
  document.body.dataset.me = profile(me).pup;
  drawPups(stars);
  drawJar(stars);
  drawCalendar();
  drawWardrobe(stars);
  return stars;
}

async function submit(event) {
  event.preventDefault();
  if (drawTotal()) return;
  const entry = readForm();
  const before = totalStars(data.entries);
  $('save').disabled = true;
  try {
    await saveEntry(entry);
    selected = entry.date;
    const after = await refresh();
    fillForm();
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

// The flat drawings show first, and stay if 3D can't load.
async function loadStages() {
  try {
    const { makeStage } = await import('./pups3d.js');
    stages = Object.fromEntries(await Promise.all(data.profiles.map(async (p) => [p.id, await makeStage(p.pup)])));
    drawPups(totalStars(data.entries));
  } catch (error) {
    console.warn('Showing flat pups instead of 3D ones.', error);
    stages = undefined;
  }
}

async function start() {
  const files = ['biscuit', 'plum', 'wardrobe', 'moods', 'jar'];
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
  // A home screen app can stay open for days: pick up the new date.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isoDate(new Date()) !== today) location.reload();
  });

  await refresh();
  $('date').value = today;
  fillForm();
  for (const input of document.querySelectorAll('input[name=me]')) {
    input.checked = input.value === me;
    input.addEventListener('change', async () => {
      await saveMe(input.value);
      await refresh();
      fillForm();
    });
  }
  $('hello').textContent = 'Log your sleep and wake your pup up.';
  $('app').hidden = false;
  loadStages();
  navigator.storage?.persist?.(); // asks the browser not to clear entries when space runs low
}

start().catch((error) => {
  console.error(error);
  $('hello').textContent = "The pups couldn't load. Refresh to try again.";
});
