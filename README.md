# Two sleepy pups

A little sleep tracker for two. Log your sleep, fill a shared jar with stars, and unlock outfits for your pups.

Open it at https://m3gabraintin-c.github.io/sleepy-pups/

It's plain HTML, CSS and JavaScript on GitHub Pages. No accounts and no setup. Pushing to `main` updates the site.

## Where entries are saved

In the browser you log them in, and nowhere else. Two phones won't show each other's entries, and clearing the browser's data deletes them.

## On your phone

Open the site and use Share (iPhone) or the browser menu (Android) to add it to the home screen. Do this before logging anything, because on iPhone the home screen version keeps its own entries, separate from Safari.

## Working on it

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000, or http://localhost:8000/test.html to check the sleep and star maths.
