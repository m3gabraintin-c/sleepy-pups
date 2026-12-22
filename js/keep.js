// Sharing with a second phone, and backup files.
import { itemsOf, load, merge, pickPup, saveProfile, startSync, stopSync } from './db.js';
import { download } from './reminder.js';
import { $, changed, share, state } from './state.js';
import { codeFrom, jarExists, makeCode, shareLink, syncNow } from './sync.js';

let invited; // the code from a link that opened the page, until it's answered

function showSync() {
  const code = state.data.sync?.code;
  $('sync-off').hidden = Boolean(code);
  $('whoami').hidden = !state.data.sync?.ask;
  $('sync-on').hidden = !code;
  if (code) $('link').value = shareLink(code);
  $('sync-state').textContent = !code ? ''
    : state.syncFailed ? "Can't reach the shared jar right now. Everything is saved here and will send later."
      : 'Sharing. Open this link on the other phone.';
  $('kept').textContent = code
    ? 'Saved on this device and in your shared jar. Anyone with your link can see it.'
    : 'Saved on this device only. Clearing your browser data deletes it.';
}

async function join(code) {
  $('join-status').textContent = 'Looking for the jar...';
  try {
    if (!await jarExists(code)) {
      $('join-status').textContent = "That link didn't find a shared jar. Check you copied all of it.";
      return;
    }
    await startSync(code, true);
    await syncNow();
    state.syncFailed = false;
    $('join-status').textContent = 'Joined.';
  } catch {
    $('join-status').textContent = "Couldn't reach the shared jar. Check you're online and try again.";
  }
  await state.draw();
  if (!$('whoami').hidden) $('whoami').scrollIntoView();
}

export function setupKeep() {
  state.showSync = showSync;
  $('sync-start').addEventListener('click', async () => {
    await startSync(makeCode());
    await saveProfile(state.me, {}); // gives the new jar something in it, so the link can be found
    $('join-status').textContent = '';
    await changed();
  });
  $('sync-stop').addEventListener('click', async () => {
    await stopSync();
    state.syncFailed = false;
    $('join-status').textContent = 'Stopped. What this phone has stays on it.';
    await state.draw();
  });
  $('link-send').addEventListener('click', async () => {
    const url = $('link').value;
    try {
      if (navigator.share) await navigator.share({ title: 'Two sleepy pups', url });
      else {
        await navigator.clipboard.writeText(url);
        $('join-status').textContent = 'Link copied.';
      }
    } catch (error) {
      if (error.name !== 'AbortError') $('link').select();
    }
  });
  $('paste-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = codeFrom($('paste').value);
    if (!code) $('join-status').textContent = "That doesn't look like a jar link.";
    else await join(code);
    $('paste').value = '';
  });
  $('join-yes').addEventListener('click', async () => {
    $('joining').hidden = true;
    state.showTab('more');
    await join(invited);
  });
  for (const button of $('whoami').querySelectorAll('button')) {
    button.addEventListener('click', async () => {
      await pickPup(button.value);
      state.showTab('tonight');
      await changed();
    });
  }
  $('join-no').addEventListener('click', () => { $('joining').hidden = true; });

  $('backup-save').addEventListener('click', async () => {
    const items = itemsOf(await load());
    download(`sleepy-pups-${state.today}.json`, JSON.stringify({ app: 'sleepy-pups', items }), 'application/json');
    $('backup-status').textContent = 'Backup saved. Keep the file somewhere safe.';
  });
  $('backup-file').addEventListener('change', async () => {
    const [file] = $('backup-file').files;
    if (!file) return;
    try {
      const saved = JSON.parse(await file.text());
      if (saved.app !== 'sleepy-pups' || !Array.isArray(saved.items)) throw new Error('not a backup');
      const count = merge(saved.items, { revive: true });
      // Restored things are older than the last share, so send everything again.
      const { sync } = await load();
      if (sync) await startSync(sync.code, sync.ask);
      $('backup-status').textContent = count ? `Restored ${count} things from the backup.` : 'Nothing in that backup was newer than what you have.';
      await changed();
    } catch {
      $('backup-status').textContent = "That file isn't a pups backup.";
    }
    $('backup-file').value = '';
  });
}

// Opened from a shared link: ask first, and take the code out of the address bar.
export function checkInvite() {
  const code = location.hash.startsWith('#join=') && codeFrom(location.hash);
  if (!code) return;
  history.replaceState(null, '', location.pathname + location.search);
  if (state.data.sync?.code === code) return;
  invited = code;
  $('joining').hidden = false;
}

// Catch up when the app comes back to the front, and every so often while it's open.
export function keepSharing() {
  share();
  setInterval(() => { if (!document.hidden) share(); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) share(); });
  window.addEventListener('online', share);
}
