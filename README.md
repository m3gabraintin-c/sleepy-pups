# Two sleepy pups

A little sleep tracker for two. Log your sleep, fill a shared jar with stars, and unlock outfits for your pups.

Open it at https://m3gabraintin-c.github.io/sleepy-pups/

It's plain HTML, CSS and JavaScript on GitHub Pages, with entries stored in Supabase. Pushing to `main` updates the site.

## Setup

1. Create a Supabase project and run `schema.sql` in its SQL editor.
2. Put the project URL and publishable key in `js/config.js`. Both are safe to publish. Never commit the secret key.
3. In Supabase, add one user per person, then turn off new sign-ups.
4. Link each user to a pup, `biscuit` or `plum`, in the SQL editor:

```sql
insert into public.profiles (id, name, pup)
select id, 'Name to show', 'biscuit' from auth.users where email = 'person@example.com';
```

A login with no pup can't see or save anything.

## On your phone

Open the site, use Share (iPhone) or the browser menu (Android) to add it to the home screen, then log in there.

## Working on it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000, or http://localhost:8000/test.html to check the sleep and star maths.
