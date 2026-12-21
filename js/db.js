import { SUPABASE_KEY, SUPABASE_URL } from './config.js';

const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { detectSessionInUrl: false } });
const PAGE = 1000; // Supabase returns at most this many rows at a time

const unwrap = ({ data, error }) => {
  if (error) throw error;
  return data;
};

export const currentUser = async () => unwrap(await client.auth.getSession()).session?.user.id;

export const logIn = async (email, password) =>
  unwrap(await client.auth.signInWithPassword({ email, password })).user.id;

// Local, so logging out here leaves your other devices alone.
export const logOut = async () => unwrap({ data: null, ...(await client.auth.signOut({ scope: 'local' })) });

export const onLogOut = (callback) =>
  client.auth.onAuthStateChange((event) => { if (event === 'SIGNED_OUT') callback(); });

export async function load() {
  const profiles = unwrap(await client.from('profiles').select().order('pup'));
  const rows = [];
  let page;
  do {
    page = unwrap(await client.from('sleep').select().order('date').order('user_id')
      .range(rows.length, rows.length + PAGE - 1));
    rows.push(...page);
  } while (page.length === PAGE);
  return {
    profiles,
    entries: rows.map((row) => ({
      user: row.user_id, date: row.date, bed: row.bed_time?.slice(0, 5) ?? null, wake: row.wake_time?.slice(0, 5) ?? null,
      nap: row.nap_minutes, mood: row.mood, note: row.note,
    })),
  };
}

export const saveEntry = async (entry) => unwrap(await client.from('sleep').upsert({
  user_id: entry.user, date: entry.date, bed_time: entry.bed, wake_time: entry.wake,
  nap_minutes: entry.nap, mood: entry.mood, note: entry.note,
}, { onConflict: 'user_id,date' }));

export const saveOutfit = async (id, type, item) =>
  unwrap(await client.from('profiles').update({ [type]: item }).eq('id', id).select().single());
