// The star jar, the weekly goal and streaks, the last seven nights, and the dream book.
import { art, el } from './dom.js';
import { badges } from './badges.js';
import { dreams, postcard } from './dreams.js';
import { openCard } from './postcards.js';
import { goodNights, PLACES, SOUVENIRS, streak, WEEK_GOAL, WEEK_STARS, weekStart } from './sleep.js';
import { $, profile, state } from './state.js';
import { WARDROBE } from './wardrobe.js';

const JAR_SLOTS = [[30, 126], [54, 128], [78, 127], [94, 112], [42, 108], [67, 107], [28, 90], [52, 88], [77, 87], [94, 74], [40, 69], [66, 66]];
const BOOK_PAGE = 4;
let wholeBook = false;
let bookOf; // whose book is open, if not your own
let starWaiting = false; // a new star falls the next time the jar is on screen
export const dropStar = () => { starWaiting = true; };
export const openOwnBook = () => { bookOf = undefined; };

export function drawJar(stars) {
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
  if (starWaiting) $('jar').querySelector('.top-star')?.classList.add('drops');
  $('star-count').textContent = `${stars} stars`;
  $('star-next').textContent = next
    ? `${next.stars - stars} more until the ${next.name.toLowerCase()}.`
    : "You've unlocked everything. Sleepy legends.";

  const { data, today } = state;
  const together = goodNights(data.entries, weekStart(today));
  $('week-count').textContent = `${Math.min(together, WEEK_GOAL)} of ${WEEK_GOAL} good nights`;
  $('week-bar').max = WEEK_GOAL;
  $('week-bar').value = together;
  $('week-hint').textContent = together >= WEEK_GOAL
    ? `Done! ${WEEK_STARS} bonus stars went in the jar.`
    : `A good night is 7 hours, from either of you. Get ${WEEK_GOAL} by Sunday for ${WEEK_STARS} bonus stars.`;

  $('streaks').replaceChildren(...data.profiles.map((p) => {
    const { count, week } = streak(data.entries, p.id, today);
    return el('p', { className: `day-entry ${p.pup}` }, el('strong', {}, p.name),
      count ? `: ${count}-night streak, ${week} of the last 7` : ': no streak yet');
  }));
}

export function drawBook() {
  const { data, me } = state;
  const owner = profile(bookOf ?? me);
  const cards = dreams(data.entries, owner.id).reverse();
  const unique = Math.min(cards.length, PLACES * SOUVENIRS);
  $('book-pups').replaceChildren(...data.profiles.map((p) => el('button', {
    type: 'button', 'aria-pressed': String(p.id === owner.id),
    onclick: () => {
      bookOf = p.id;
      drawBook();
      $('book-pups').querySelector('[aria-pressed=true]').focus();
    },
  }, p.name)));
  $('book-count').textContent = cards.length
    ? `${owner.name} has ${unique} of ${PLACES * SOUVENIRS} postcards.`
    : `Log a night and ${owner.name} brings back a postcard.`;
  $('book').replaceChildren(...cards.slice(0, wholeBook ? cards.length : BOOK_PAGE).map((c) => postcard(c, owner, openCard)));
  $('book-more').hidden = cards.length <= BOOK_PAGE;
  $('book-more').textContent = wholeBook ? 'Show fewer' : `Show all ${cards.length}`;
}

// A badge's picture fills its circle if it's a place, and sits in the middle if it's a thing.
const medal = (icon) => (icon.startsWith('place') ? art('25 0 110 110', [{ id: icon }])
  : icon.startsWith('mood') ? art('-8 -8 80 80', [{ id: icon }]) : art('-17 -17 34 34', [{ id: icon }]));

let allBadges = false;
export function drawBadges() {
  const all = badges(state.data.entries, state.today);
  $('badge-count').textContent = `${all.filter((b) => b.won).length} of ${all.length}`;
  // The nearest ones first. The rest are a tap away.
  const left = all.filter((b) => !b.won).sort((a, b) => b.have / b.need - a.have / a.need);
  const show = allBadges || !left.length ? all : left.slice(0, 4);
  $('badges-more').hidden = !left.length;
  $('badges-more').textContent = allBadges ? 'Show what’s next' : `See all ${all.length}`;
  $('badges').replaceChildren(...show.map((b) => {
    const progress = !b.won && b.need > 1 ? `, ${b.have} of ${b.need}` : '';
    return el('li', { className: b.won ? 'badge won' : 'badge' }, el('span', { className: 'medal' }, medal(b.icon)),
      el('strong', {}, b.name), el('span', { className: 'small' }, b.won ? `${b.how}. Done!` : b.how + progress));
  }));
}

export function setupProgress() {
  $('badges-more').addEventListener('click', () => { allBadges = !allBadges; drawBadges(); });
  $('book-more').addEventListener('click', () => { wholeBook = !wholeBook; drawBook(); });
  $('jar').addEventListener('animationend', () => { starWaiting = false; });
}
