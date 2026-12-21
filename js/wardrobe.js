// id matches a drawing in art/wardrobe.svg. type matches a slot on the pup. Keep it sorted by stars.
export const WARDROBE = [
  { id: 'nightcap', type: 'hat', stars: 20, name: 'Striped nightcap' },
  { id: 'nightlight', type: 'bedside', stars: 40, name: 'Mushroom night light' },
  { id: 'gingham', type: 'blanket', stars: 60, name: 'Mint gingham blanket' },
  { id: 'milk', type: 'bedside', stars: 90, name: 'Warm milk' },
  { id: 'cloud', type: 'bed', stars: 120, name: 'Cloud pillow bed' },
  { id: 'lavender', type: 'bedside', stars: 160, name: 'Lavender pot' },
  { id: 'daisies', type: 'hat', stars: 200, name: 'Daisy crown' },
  { id: 'garland', type: 'overhead', stars: 260, name: 'Star garland' },
  { id: 'patchwork', type: 'blanket', stars: 320, name: 'Patchwork quilt' },
  { id: 'mobile', type: 'overhead', stars: 380, name: 'Cloud mobile' },
  { id: 'teacup', type: 'bed', stars: 450, name: 'Teacup bed' },
  { id: 'fairylights', type: 'overhead', stars: 520, name: 'Fairy lights' },
  { id: 'beret', type: 'hat', stars: 600, name: 'Strawberry beret' },
  { id: 'starry', type: 'blanket', stars: 800, name: 'Starry blanket' },
  { id: 'moon', type: 'bed', stars: 1000, name: 'Crescent moon bed' },
];

// The part of the flat pup picture each kind of thing is drawn in, for the wardrobe buttons.
export const PREVIEW_BOX = {
  hat: '35 14 125 70', blanket: '108 58 126 102', bed: '4 118 242 98', bedside: '188 128 64 84', overhead: '8 -4 236 66',
};
export const SLOTS = ['hat', 'blanket', 'bed', 'bedside', 'overhead'];
