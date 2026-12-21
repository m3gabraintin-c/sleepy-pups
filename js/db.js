// shortcut: everything is saved in this browser only, swap this file for a shared store if two phones need to match.
const KEY = 'sleepy-pups';

const read = () => JSON.parse(localStorage.getItem(KEY)) || {
  me: 'biscuit',
  profiles: [
    { id: 'biscuit', name: 'Biscuit', pup: 'biscuit', hat: null, blanket: null, bed: null },
    { id: 'plum', name: 'Plum', pup: 'plum', hat: null, blanket: null, bed: null },
  ],
  entries: [],
};
const write = (data) => localStorage.setItem(KEY, JSON.stringify(data));

export const load = async () => read();

export async function saveMe(id) {
  write({ ...read(), me: id });
}

export async function saveEntry(entry) {
  const data = read();
  data.entries = data.entries.filter((e) => e.user !== entry.user || e.date !== entry.date);
  data.entries.push(entry);
  write(data);
}

export async function saveOutfit(id, type, item) {
  const data = read();
  data.profiles.find((p) => p.id === id)[type] = item;
  write(data);
}
