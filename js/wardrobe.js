// id matches a drawing in art/wardrobe.svg and a builder in pups3d.js. type matches a slot on the pup. Keep it sorted by stars.
export const WARDROBE = [
  { id: 'nightcap', type: 'hat', stars: 20, name: 'Striped nightcap' },
  { id: 'sleepmask', type: 'hat', stars: 30, name: 'Sleep mask', box: '40 74 90 46' },
  { id: 'nightlight', type: 'bedside', stars: 40, name: 'Mushroom night light' },
  { id: 'gingham', type: 'blanket', stars: 60, name: 'Mint gingham blanket' },
  { id: 'slippers', type: 'feet', stars: 75, name: 'Bunny slippers' },
  { id: 'milk', type: 'bedside', stars: 90, name: 'Warm milk' },
  { id: 'books', type: 'bedside', stars: 105, name: 'Bedtime books' },
  { id: 'cloud', type: 'bed', stars: 120, name: 'Cloud pillow bed' },
  { id: 'bearhood', type: 'hat', stars: 140, name: 'Bear-ear hood', box: '22 40 126 106' },
  { id: 'lavender', type: 'bedside', stars: 160, name: 'Lavender pot' },
  { id: 'snail', type: 'bedside', stars: 180, name: 'Sleepy snail plush', box: '184 142 72 68' },
  { id: 'daisies', type: 'hat', stars: 200, name: 'Daisy crown' },
  { id: 'scarf', type: 'neck', stars: 230, name: 'Chunky knit scarf' },
  { id: 'garland', type: 'overhead', stars: 260, name: 'Star garland' },
  { id: 'fireflies', type: 'bedside', stars: 290, name: 'Jar of fireflies' },
  { id: 'patchwork', type: 'blanket', stars: 320, name: 'Patchwork quilt' },
  { id: 'beanie', type: 'hat', stars: 350, name: 'Strawberry beanie' },
  { id: 'mobile', type: 'overhead', stars: 380, name: 'Cloud mobile' },
  { id: 'toast', type: 'blanket', stars: 410, name: 'Toast blanket' },
  { id: 'teacup', type: 'bed', stars: 450, name: 'Teacup bed' },
  { id: 'raincloud', type: 'overhead', stars: 480, name: 'Raincloud of hearts', box: '70 -4 110 72' },
  { id: 'fairylights', type: 'overhead', stars: 520, name: 'Fairy lights' },
  { id: 'cloudpjs', type: 'outfit', stars: 560, name: 'Cloud pyjamas' },
  { id: 'beret', type: 'hat', stars: 600, name: 'Strawberry beret' },
  { id: 'daisychain', type: 'hat', stars: 650, name: 'Daisy chain', box: '40 48 104 76' },
  { id: 'droopycap', type: 'hat', stars: 700, name: 'Droopy pom-pom cap', box: '36 6 130 110' },
  { id: 'peapod', type: 'blanket', stars: 750, name: 'Pea pod sleeping bag', box: '50 82 190 82' },
  { id: 'starry', type: 'blanket', stars: 800, name: 'Starry blanket' },
  { id: 'beepack', type: 'back', stars: 850, name: 'Honey-bee backpack' },
  { id: 'planets', type: 'overhead', stars: 900, name: 'Paper moon and planets' },
  { id: 'heartquilt', type: 'blanket', stars: 950, name: 'Patchwork heart quilt' },
  { id: 'moon', type: 'bed', stars: 1000, name: 'Crescent moon bed' },
  { id: 'teaparty', type: 'bed', stars: 1100, name: 'Rose tea party bed' },
  { id: 'rockingmoon', type: 'bed', stars: 1250, name: 'Rocking moon bed', box: '2 0 230 216' },
  { id: 'mothwings', type: 'back', stars: 1500, name: 'Glowing moth wings', box: '84 8 128 106' },
];

// The part of the flat pup picture each kind of thing is drawn in, for the wardrobe buttons. An item's own box wins.
export const PREVIEW_BOX = {
  hat: '35 14 125 70', neck: '38 120 100 62', outfit: '66 70 150 96', back: '112 26 84 66', feet: '64 128 158 44',
  blanket: '108 58 126 102', bed: '4 118 242 98', bedside: '188 128 64 84', overhead: '8 -4 236 66',
};
export const SLOTS = Object.keys(PREVIEW_BOX);

// The buttons above the wardrobe.
export const SHELVES = [
  ['All', SLOTS], ['Head', ['hat']], ['Body', ['neck', 'outfit', 'back', 'feet']], ['Blankets', ['blanket']],
  ['Beds', ['bed']], ['Beside', ['bedside']], ['Above', ['overhead']],
];
