import { el } from './dom.js';
import { addDays, dayMinutes, formatMinutes, isoDate, parseDate } from './sleep.js';

const TALLEST = 12 * 60;
const dayName = (iso, options) => parseDate(iso).toLocaleDateString(undefined, options);

const describe = (iso, profiles, find) =>
  `${dayName(iso, { weekday: 'long', day: 'numeric', month: 'long' })}. ` +
  profiles.map((p) => {
    const entry = find(p.id, iso);
    return `${p.name}: ${entry ? formatMinutes(dayMinutes(entry)) : 'nothing logged'}`;
  }).join(', ');

export function weekView({ end, today, selected, profiles, find, pick }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(end, i - 6));
  return el('div', { className: 'week' }, ...days.map((iso) => {
    const bars = profiles.map((p) => {
      const entry = find(p.id, iso);
      const mins = entry ? dayMinutes(entry) : 0;
      const bar = el('span', { className: `bar ${p.pup}` });
      bar.style.height = `${Math.min(100, (mins / TALLEST) * 100)}%`;
      return el('span', { className: 'bar-slot' },
        el('span', { className: 'bar-number' }, entry ? String(Math.round(mins / 6) / 10) : ''),
        entry ? bar : el('span', { className: 'bar empty' }));
    });
    return el('button', {
      type: 'button', className: 'day', onclick: () => pick(iso),
      'aria-label': describe(iso, profiles, find), 'aria-pressed': String(iso === selected),
    }, el('span', { className: 'bars' }, ...bars),
    el('span', { className: 'day-label' }, iso === today ? 'Today' : dayName(iso, { weekday: 'short' })));
  }));
}

export function monthView({ month, today, selected, profiles, find, pick }) {
  const first = parseDate(month);
  const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const blanks = (first.getDay() + 6) % 7; // weeks start on Monday
  const grid = el('div', { className: 'month' });
  for (const letter of ['M', 'T', 'W', 'T', 'F', 'S', 'S']) {
    grid.append(el('span', { className: 'month-head', 'aria-hidden': 'true' }, letter));
  }
  for (let i = 0; i < blanks; i++) grid.append(el('span'));
  for (let d = 1; d <= count; d++) {
    const iso = isoDate(new Date(first.getFullYear(), first.getMonth(), d));
    const dots = profiles.map((p) => {
      const entry = find(p.id, iso);
      const dot = el('span', { className: `dot ${entry ? p.pup : 'empty'}` });
      if (entry) dot.style.setProperty('--depth', `${Math.min(100, Math.round((dayMinutes(entry) / 540) * 100))}%`);
      return dot;
    });
    grid.append(el('button', {
      type: 'button', className: 'month-day', disabled: iso > today, onclick: () => pick(iso),
      'aria-label': describe(iso, profiles, find), 'aria-pressed': String(iso === selected),
    }, String(d), el('span', { className: 'dots' }, ...dots)));
  }
  return grid;
}
