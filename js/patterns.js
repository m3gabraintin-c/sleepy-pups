// When you slept, night by night, and what goes with sleeping longer.
import { el } from './dom.js';
import { addDays, formatMinutes, nightMinutes, parseDate, patterns, whatHelps } from './sleep.js';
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
    const pick = () => {
      picked = night.date;
      $('pattern-pick').textContent = describe(night);
      for (const c of columns.children) c.classList.toggle('picked', c.dataset.date === picked);
    };
    const column = el('button', { type: 'button', className: night.date === picked ? 'column picked' : 'column', 'aria-label': describe(night), onclick: pick, onpointerenter: pick, onfocus: pick }, ...(night.entry ? [bar] : []));
    column.dataset.date = night.date;
    return column;
  }));
  // With 90 columns nobody wants to tab through every one: the arrow keys move between nights instead.
  [...columns.children].forEach((c, i) => { c.tabIndex = i === columns.children.length - 1 ? 0 : -1; });
  columns.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: 'previousElementSibling', ArrowRight: 'nextElementSibling' }[e.key];
    if (step) e.target[step]?.focus();
  });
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
    $('tiles').replaceChildren(
      tile('Average night', formatMinutes(Math.round(found.slept)), `${found.count} of ${days} nights logged`),
      tile('Usual bedtime', clock(found.bed), `give or take ${formatMinutes(found.sway)}`),
      tile('Usual wake-up', clock(found.wake)),
      ...(found.lieIn === null ? [] : [tile('Weekends', Math.abs(found.lieIn) < 10 ? 'About the same' : `${formatMinutes(Math.abs(found.lieIn))} ${found.lieIn > 0 ? 'longer' : 'shorter'}`, 'than weekdays')]),
    );
    $('plot').replaceChildren(chart(p, found));
    $('plot-from').textContent = shortDate(addDays(today, 1 - days));
    const night = found.nights.find((n) => n.date === picked);
    $('pattern-pick').textContent = night ? describe(night) : 'Tap a night to see its times.';
  }

  const helps = whatHelps(data.entries, p.id);
  const answered = data.entries.filter((e) => e.user === p.id && e.bed && e.tags).length;
  $('helps').replaceChildren(...helps.map(({ name, change, yes, no }) => el('li', { className: change > 0 ? 'more' : 'less' },
    el('strong', {}, name), el('span', {}, `${formatMinutes(Math.abs(change))} ${change > 0 ? 'more' : 'less'} sleep`),
    el('span', { className: 'small' }, `${yes} nights with, ${no} without`))));
  $('helps-hint').textContent = helps.length ? 'These things went together in your log. That doesn’t prove one caused the other.'
    : answered >= 6 ? 'Nothing stands out yet. Keep answering “What was yesterday like?” in the morning.'
      : 'After Good morning, tick what yesterday was like. Once there are a few nights with and without something, this shows how the sleep compared.';
}
