// The pups' bedroom, drawn behind them: the real time of day and moon in the window, and each pup's latest dream on the wall.
import { art } from './dom.js';
import { moonPath, moonPhase, phaseName, timeOfDay } from './sky.js';

const SKIES = {
  dawn: ['#BFD3F6', '#FBD9D3', '#FDEBC8'], day: ['#A9D3F7', '#CDE8FA', '#EAF6FE'],
  sunset: ['#9C93D6', '#F3AFC0', '#FCD9A6'], night: ['#2B3070', '#474D9B', '#8580C6'],
};
const STARS = [[139, 84, 1.3], [152, 104, 0.9], [163, 80, 1], [176, 95, 1.4], [188, 79, 0.9], [206, 88, 1.1], [246, 128, 1.2], [229, 120, 0.8], [145, 130, 1.1], [215, 111, 0.8], [168, 121, 0.8]];
const cloud = (x, y, s, name) => `<g class="${name}"><path transform="translate(${x} ${y}) scale(${s})" d="M0 0q-1-9 9-8 4-9 13-4 12-2 9 7 7 5-2 5Z"/></g>`;

const window_ = (now) => {
  const time = timeOfDay(now.getHours() + now.getMinutes() / 60);
  const [top, middle, low] = SKIES[time];
  const night = time === 'night';
  const phase = moonPhase(now);
  const light = night
    ? `<g class="twinkle">${STARS.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><path class="shooting" d="M150 82l16 7"/>
       <g transform="translate(234 97)"><circle r="12" fill="#5C62AE"/><path d="${moonPath(phase, 12)}" fill="#FCEBAA"/></g>`
    : `<circle cx="${{ dawn: 158, day: 232, sunset: 236 }[time]}" cy="${{ dawn: 134, day: 95, sunset: 136 }[time]}" r="13" fill="#FBE38E"/>
       <g fill="#fff" opacity=".9">${cloud(140, 100, 0.8, 'drifts')}${cloud(196, 122, 0.95, 'drifts slow')}</g>`;
  return `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".6" stop-color="${middle}"/><stop offset="1" stop-color="${low}"/></linearGradient>
    <clipPath id="pane"><path d="M130 162V112a65 42 0 0 1 130 0v50Z"/></clipPath></defs>
    <g clip-path="url(#pane)"><rect x="130" y="68" width="130" height="96" fill="url(#sky)"/>${light}
      <path d="M126 152q22-14 44-3 26-13 50 0 20-8 44 3v14H126Z" fill="${night ? '#3B3A72' : '#A9D9BE'}"/></g>`;
};

let drawn = '';
export function drawRoom(box, cards, now = new Date()) {
  const key = [timeOfDay(now.getHours()), now.toDateString(), ...cards.map((c) => c && `${c.place}-${c.souvenir}`)].join();
  if (key === drawn) return;
  drawn = key;
  // Fixed drawing, no words from anyone's entries in it.
  box.innerHTML = `<svg viewBox="0 0 390 350" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
    <rect class="wall" x="-200" y="-200" width="790" height="460"/>
    <g class="dots-paper">${Array.from({ length: 78 }, (_, i) => `<circle cx="${-90 + (i % 13) * 46 + (Math.floor(i / 13) % 2) * 23}" cy="${20 + Math.floor(i / 13) * 38}" r="2.2"/>`).join('')}</g>
    <g transform="translate(0 14)">${window_(now)}
    <g class="frame" fill="none"><path d="M130 162V112a65 42 0 0 1 130 0v50Z" stroke-width="7"/><path d="M195 70v92M130 120h130" stroke-width="4"/></g>
    <rect class="sill" x="120" y="160" width="150" height="9" rx="4.5"/>
    <g class="curtain"><path d="M118 64q14 44-4 96h22q14-44 2-90Z"/><path d="M272 64q-14 44 4 96h-22q-14-44-2-90Z"/><rect class="rod" x="104" y="60" width="182" height="6" rx="3"/></g></g>
    <rect class="skirting" x="-200" y="250" width="790" height="12"/>
    <rect class="floor" x="-200" y="262" width="790" height="300"/>
    <path class="boards" d="M-200 290H590M-200 324H590M40 262v28M150 290v34M250 262v28M340 290v34M90 324v40M290 324v40"/>
    <ellipse class="rug" cx="195" cy="300" rx="186" ry="34"/><ellipse class="rug-line" cx="195" cy="300" rx="172" ry="28"/>
  </svg>`;
  const svg = box.firstElementChild;
  const paint = (x, card) => {
    if (!card) return;
    const picture = art('0 0 160 110', [{ id: `place-${card.place}` }]);
    for (const [name, value] of Object.entries({ x, y: 100, width: 58, height: 40 })) picture.setAttribute(name, value);
    const edge = document.createElementNS(svg.namespaceURI, 'rect');
    for (const [name, value] of Object.entries({ x: x - 2, y: 98, width: 62, height: 44, rx: 4, class: 'picture' })) edge.setAttribute(name, value);
    svg.insertBefore(picture, svg.querySelector('.skirting'));
    svg.insertBefore(edge, svg.querySelector('.skirting'));
  };
  paint(24, cards[0]);
  paint(308, cards[1]);
  box.title = timeOfDay(now.getHours()) === 'night' ? phaseName(now) : '';
}
