// Dream postcards. The pictures are in art/dreams.svg, numbered in the same order as these names.
import { art, el } from './dom.js';
import { cardAt, nightsInOrder, onTime } from './sleep.js';

const PLACES = ['the moon', 'the seaside', 'Cloud Town', 'the strawberry fields', 'a sleepy library', 'the snowy hills',
  'the tea garden', 'a balloon ride', 'the bottom of the sea', 'a midnight bakery', 'a forest campfire', 'the rainbow bridge'];
const SOUVENIRS = ['a seashell', 'a shiny button', 'a pocket star', 'a lucky leaf', 'a soft feather',
  'half a cookie', 'a tiny key', 'a pressed flower', 'a glass marble', 'a silk ribbon'];

// Every card this pup has brought home, oldest first. Worked out from the log, so both phones get the same book.
export const dreams = (entries, user) => nightsInOrder(entries, user)
  .map((entry, i) => ({ ...cardAt(i, user === 'plum' ? 5 : 0), entry, gold: onTime(entry) }));

export const layers = ({ place, souvenir }, { pup }) => [
  { id: `place-${place}` }, { id: `dreamer-${pup}`, x: 32, y: 86 },
  { id: 'stamp', x: 137, y: 23 }, { id: `souvenir-${souvenir}`, x: 137, y: 23 },
];
export const dreamWords = ({ place, souvenir }, { name }) => `${name} dreamed about ${PLACES[place]} and brought back ${SOUVENIRS[souvenir]}.`;

export function postcard(card, owner, open) {
  return el('figure', { className: card.gold ? 'postcard gold' : 'postcard' },
    el('button', { type: 'button', className: 'look', 'aria-label': `Look closer: ${dreamWords(card, owner)}`, onclick: () => open(card, owner) }, art('0 0 160 110', layers(card, owner))),
    el('figcaption', {}, dreamWords(card, owner)));
}
