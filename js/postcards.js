// A postcard up close, with the night it came from, and a picture of it to send.
import { art, el } from './dom.js';
import { dreamWords, layers } from './dreams.js';
import { download } from './reminder.js';
import { dayMinutes, formatMinutes, parseDate } from './sleep.js';
import { $ } from './state.js';

const longDate = (iso) => parseDate(iso).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
let open; // [card, pup]

export function openCard(card, owner) {
  open = [card, owner];
  $('card-picture').replaceChildren(art('0 0 160 110', layers(card, owner)));
  $('card-words').textContent = dreamWords(card, owner);
  $('card-night').textContent = `${longDate(card.entry.date)}. Slept ${formatMinutes(dayMinutes(card.entry))}.`;
  $('card-note').textContent = card.entry.note;
  $('card-status').textContent = '';
  $('card').showModal();
}

// The drawing on its own, with every piece it points at copied in.
function standalone(picture) {
  const svg = picture.cloneNode(true);
  const defs = document.createElementNS(svg.namespaceURI, 'defs');
  const have = new Set();
  const collect = (node) => {
    for (const use of node.querySelectorAll('use')) {
      const id = use.getAttribute('href').slice(1);
      if (have.has(id)) continue;
      have.add(id);
      const piece = document.querySelector(`#drawings [id="${id}"]`);
      defs.append(piece.cloneNode(true));
      collect(piece);
    }
  };
  collect(svg);
  svg.prepend(defs);
  svg.setAttribute('width', 960);
  svg.setAttribute('height', 660);
  return new XMLSerializer().serializeToString(svg);
}

async function picture([card, owner]) {
  const url = URL.createObjectURL(new Blob([standalone($('card-picture').firstElementChild)], { type: 'image/svg+xml' }));
  const image = new Image();
  image.src = url;
  await image.decode();
  const canvas = el('canvas', { width: 1080, height: 1080 });
  const c = canvas.getContext('2d');
  c.fillStyle = card.gold ? '#FFF3C4' : '#EEF6FD';
  c.fillRect(0, 0, 1080, 1080);
  c.fillStyle = '#fff';
  c.beginPath();
  c.roundRect(30, 30, 1020, 1020, 48);
  c.fill();
  c.save();
  c.beginPath();
  c.roundRect(60, 60, 960, 660, 32);
  c.clip();
  c.drawImage(image, 60, 60, 960, 660);
  c.restore();
  URL.revokeObjectURL(url);
  c.fillStyle = '#4B4160';
  c.textAlign = 'center';
  c.font = '800 46px Nunito, system-ui, sans-serif';
  const lines = [''];
  for (const word of dreamWords(card, owner).split(' ')) {
    if (c.measureText(`${lines.at(-1)} ${word}`).width > 900) lines.push(word);
    else lines.push(`${lines.pop()} ${word}`.trim());
  }
  lines.forEach((line, i) => c.fillText(line, 540, 800 + i * 58));
  c.font = '500 34px Nunito, system-ui, sans-serif';
  c.fillText(longDate(card.entry.date), 540, 1005); // never the note: that's private
  return new Promise((done, fail) => { canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error('no picture'))), 'image/png'); });
}

export function setupPostcards() {
  $('card-close').addEventListener('click', () => $('card').close());
  $('card').addEventListener('click', (e) => { if (e.target === $('card')) $('card').close(); }); // outside it
  $('card-share').addEventListener('click', async () => {
    try {
      const blob = await picture(open);
      const file = new File([blob], `dream-${open[0].entry.date}.png`, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
      else {
        download(file.name, blob, 'image/png');
        $('card-status').textContent = 'Picture saved.';
      }
    } catch (error) {
      if (error.name !== 'AbortError') $('card-status').textContent = "That didn't work. Try again.";
    }
  });
}
