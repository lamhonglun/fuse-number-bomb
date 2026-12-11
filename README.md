# FUSE 數字炸彈 — Christmas Hall Edition

Single-page Christmas party number-guessing game. Static files only — deploy on **GitHub Pages** with no build step.

## Files

- `index.html` — structure & bilingual UI
- `styles.css` — Christmas Hall theme (projector + mobile)
- `app.js` — game logic & Web Audio sound effects

## Play locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## GitHub Pages

Settings → Pages → Deploy from branch → `/` (root). Site serves `index.html` directly.

## Modes

- **拆彈 Defuse** — guess the secret before the fuse runs out
- **傳炸彈 Pass the bomb** — 2 players or vs Dealer AI (midpoint of the live window); whoever hits the secret loses

Optional **per-guess timer**: custom duration in seconds (3–600) or minutes (1–10). In Defuse, timeout burns one fuse; in Pass the bomb, timeout gently pops the bomb for the current player.

Sound starts **muted** for hall projectors; unmute from the top bar.
