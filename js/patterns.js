// When you slept, night by night, and what goes with sleeping longer.
import { el } from './dom.js';
import { addDays, ENOUGH, formatMinutes, nightMinutes, onTime, parseDate, patterns, recap, whatHelps } from './sleep.js';
import { $, clock, profile, state } from './state.js';

const RANGES = [[14, '2 weeks'], [30, 'Month'], [90, '3 months']];
let days = 14;
let owner; // whose nights are showing, if not your own
let picked = null;
export const showOwnPatterns = () => { owner = undefined; picked = null; };

const tile = (label, value, more = '') => el('div', { className: 'tile' }, el('span', { className: 'small' }, label), el('strong', {}, value), el('span', { className: 'small' }, more));
const shortDate = (iso, options = { day: 'numeric', month: 'short' }) => parseDate(iso).toLocaleDateString(undefined, options);
const hour = (n) => new Date(2000, 0, 1, (n / 60 + 12) % 24).toLocaleTimeString(undefined, { hour: 'numeric' });

function describe({ date, entry }) {
  const day = shortDate(date, { weekday: 'long', day: 'numeric', month: 'long' });
  return entry ? `${day}: ${clock(entry.bed)} to ${clock(entry.wake)}, ${formatMinutes(nightMinutes(entry))}` : `${day}: nothing logged`;
}

let shownNights = [];
function pick(night) {
  picked = night.date;
  $('pattern-pick').textContent = describe(night);
  for (const c of document.querySelectorAll('.column')) c.classList.toggle('picked', c.dataset.date === picked);
}
export function setupPatterns() {
  const step = (by) => {
    const at = shownNights.findIndex((n) => n.date === picked);
    pick(shownNights[at < 0 ? shownNights.length - 1 : Math.min(shownNights.length - 1, Math.max(0, at + by))]);
  };
  $('night-before').addEventListener('click', () => step(-1));
  $('night-after').addEventListener('click', () => step(1));
}

// Each night hangs from its bedtime down to its wake time, so uneven bedtimes show as a jagged top edge.
function chart(p, { nights }) {
  const slept = nights.filter((n) => n.entry);
  const top = Math.floor((Math.min(...slept.map((n) => n.start)) - 20) / 120) * 120;
  const bottom = Math.ceil((Math.max(...slept.map((n) => n.end)) + 20) / 120) * 120;
  const at = (n) => `${((n - top) / (bottom - top)) * 100}%`;
  const plot = el('div', { className: `plot ${p.pup}` });
  for (let n = top; n <= bottom; n += (bottom - top > 960 ? 240 : 120)) {
    const line = el('span', { className: 'gridline' }, el('span', {}, hour(n)));
    line.style.top = at(n);
    plot.append(line);
  }
  const columns = el('div', { className: days > 31 ? 'columns many' : 'columns' }, ...nights.map((night) => {
    const bar = el('span', { className: 'night-bar' });
    if (night.entry) {
      bar.style.top = at(night.start);
      bar.style.height = `${((night.end - night.start) / (bottom - top)) * 100}%`;
    }
    const column = el('span', { className: night.date === picked ? 'column picked' : 'column' }, ...(night.entry ? [bar] : []));
    column.dataset.date = night.date;
    return column;
  }));
  // The bars are too thin to hit one by one, so a tap or a drag anywhere picks the nearest night.
  const point = (e) => {
    const { left, width } = columns.getBoundingClientRect();
    pick(nights[Math.min(nights.length - 1, Math.max(0, Math.floor(((e.clientX - left) / width) * nights.length)))]);
  };
  columns.addEventListener('pointerdown', point);
  columns.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || e.buttons) point(e); });
  plot.append(columns);
  return plot;
}

export function drawPatterns() {
  const { data, me, today } = state;
  const p = profile(owner ?? me);
  const chooser = (items, pressed, choose) => items.map(([value, name]) => el('button', {
    type: 'button', 'aria-pressed': String(value === pressed),
    onclick: ({ currentTarget }) => {
      const [box, i] = [currentTarget.parentElement, [...currentTarget.parentElement.children].indexOf(currentTarget)];
      choose(value);
      picked = null;
      drawPatterns();
      box.children[i].focus({ preventScroll: true });
    },
  }, name));
  $('pattern-days').replaceChildren(...chooser(RANGES, days, (value) => { days = value; }));
  $('pattern-pups').replaceChildren(...chooser(data.profiles.map((q) => [q.id, q.name]), p.id, (value) => { owner = value; }));

  const found = patterns(data.entries, p.id, today, days);
  const enough = found.count >= 3;
  $('pattern-empty').hidden = enough;
  $('pattern-empty').textContent = `Three logged nights and ${p.name}'s patterns show up here.`;
  $('pattern-body').hidden = !enough;
  if (enough) {
    const goals = found.nights.flatMap((n) => (n.entry?.target ? [n.entry] : []));
    const { best } = recap(data.entries, p.id, today);
    $('pattern-best').textContent = best ? `${p.name} has felt most rested going to bed ${best}.` : '';
    $('tiles').replaceChildren(
      tile('Average night', formatMinutes(Math.round(found.slept)), `${found.count} of ${days} nights logged`),
      tile('Usual bedtime', clock(found.bed), `give or take ${formatMinutes(found.sway)}`),
      tile('Usual wake-up', clock(found.wake)),
      ...(goals.length ? [tile('In bed on time', `${goals.filter(onTime).length} of ${goals.length}`, 'nights with a goal')] : []),
      ...(found.lieIn === null ? [] : [tile('Weekends', Math.abs(found.lieIn) < 10 ? 'About the same' : `${formatMinutes(Math.abs(found.lieIn))} ${found.lieIn > 0 ? 'longer' : 'shorter'}`, 'than weekdays')]),
    );
    shownNights = found.nights;
    $('plot').replaceChildren(chart(p, found));
    $('plot-from').textContent = shortDate(addDays(today, 1 - days));
    const night = found.nights.find((n) => n.date === picked);
    $('pattern-pick').textContent = night ? describe(night) : 'Tap a night to see its times.';
  }

  const helps = whatHelps(data.entries, p.id);
  const answered = data.entries.filter((e) => e.user === p.id && e.bed && e.tags).length;
  $('helps').replaceChildren(...helps.map(({ name, change, rested, yes, no }) => el('li', {},
    el('strong', {}, name), el('span', {}, change ? `${formatMinutes(Math.abs(change))} ${change > 0 ? 'more' : 'less'} sleep` : `Felt ${rested > 0 ? 'more' : 'less'} rested`),
    el('span', { className: 'small' }, `${yes} nights with, ${no} without${change && rested ? `. Felt ${rested > 0 ? 'more' : 'less'} rested too` : ''}`))));
  $('helps-hint').textContent = helps.length ? 'So far, in your log. The gap is bigger than your usual ups and downs, but that doesn’t prove one caused the other.'
    : answered >= ENOUGH * 2 ? 'Nothing stands out from your usual ups and downs. That’s a fine answer too.'
      : `After Good morning, tick what yesterday was like. It takes ${ENOUGH} nights with something and ${ENOUGH} without before this compares them.`;
}
