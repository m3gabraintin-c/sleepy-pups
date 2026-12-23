# Two sleepy pups

A little sleep tracker for two. Tap Goodnight and Good morning (or type your times in), fill a shared jar with stars, dress your pups and collect the postcards they dream up.

Open it at https://m3gabraintin-c.github.io/sleepy-pups/

It's plain HTML, CSS and JavaScript on GitHub Pages. No accounts. Pushing to `main` updates the site.

## Stars

1 per full hour (up to 9 a day each), 2 for getting to bed within 30 minutes of your goal, 3 when you both get 7 hours, and 10 when you have 10 good nights between you from Monday to Sunday.

## Lights

The bedroom window follows the clock and shows the real phase of the moon, and the pictures on the wall are each pup's latest dream. Everything goes dark from 8 pm to 6 am and while your pup is tucked in. Change that under More > "Lights".

## Drift off

Sleep sounds are made on the phone (`js/sounds.js`), so they work offline, and stop by themselves after the time you pick. "Breathe with" paces two minutes of slow breathing.

## Patterns and badges

Both are worked out from the log every time, so old nights count and nothing extra is stored. The one new thing saved with a night is what the day before was like, for "What goes with better sleep". It needs three nights with something and three without, and it only shows what went together, not what caused what.

## Where entries are saved

In the browser you log them in. Save a backup now and then, because clearing the browser's data deletes them.

To see the same jar on two phones, make a shared link under More > "Two phones" and open it, or paste it, on the other one. There's no login: anyone with the link can read and change the jar. The shared copy is kept in Supabase, set up by `supabase/sync.sql`. A free Supabase project is paused after a week without use, and has to be restored from the Supabase dashboard before sharing works again.

## Names

Tap a pup's name, or go to More > "Pup names", to change it. A new name shows on both phones when you share a jar. Leave it empty to get the first name back.

## Offline

`sw.js` keeps a copy of the app on the phone, so it opens at once and works with no signal. After an update, the first open still shows the old copy and offers a Refresh button. Add any new app file to the list at the top of `sw.js`. It's switched off on `localhost`, so what you see while working on the app is what's on disk.

## On your phone

Open the site and use Share (iPhone) or the browser menu (Android) to add it to the home screen. Do this before logging anything, because on iPhone the home screen version keeps its own entries, separate from Safari. A shared link opens in Safari, so to join from the home screen version, paste the link under "Two phones".

## Working on it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000, or http://localhost:8000/test.html to check the sleep, star and streak maths.
