// Two phones, one jar, no login: whoever has the jar's private link can read and write it.
import { SYNC_KEY, SYNC_URL } from './config.js';
import { itemsOf, load, markSynced, merge } from './db.js';

const BATCH = 1000;

export const makeCode = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replaceAll('+', '-').replaceAll('/', '_');
// The part after # never leaves the browser when the page is opened, so it stays out of server logs.
export const shareLink = (code) => `${location.origin}${location.pathname}#join=${code}`;
export const codeFrom = (pasted) => pasted.trim().match(/(?:#join=|^)([A-Za-z0-9_-]{32})$/)?.[1] ?? null;

async function call(secret, changes, since) {
  const response = await fetch(`${SYNC_URL}/rest/v1/rpc/pups_sync`, {
    method: 'POST',
    headers: { apikey: SYNC_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ secret, changes, since }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Sharing answered ${response.status}`);
  return response.json();
}

export const jarExists = async (code) => (await call(code, [], null)).items.length > 0;

async function once() {
  const data = await load();
  if (!data.sync) return 0;
  const { code, since, pushed, run } = data.sync;
  const started = Date.now();
  const changes = itemsOf(data).filter((item) => item.at > pushed);
  let answer;
  let sent = 0;
  do {
    answer = await call(code, changes.slice(sent, sent + BATCH), since);
    sent += BATCH;
  } while (sent < changes.length);
  const arrived = merge(answer.items);
  markSynced(run, answer.now, started - 1);
  return arrived;
}

// One at a time, so a change made mid-sync goes out on the next round.
let queue = Promise.resolve();
export const syncNow = () => (queue = queue.then(once, once));
