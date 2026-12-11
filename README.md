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

- **拆彈模式 Defuse** — guess the secret before the fuse runs out. Wrong calls burn a fuse segment and reveal 再大啲 Higher / 再細啲 Lower.
- **傳炸彈 Pass the bomb** — 2 players or vs Dealer AI (midpoint of the live window); whoever hits the secret loses.
- **中招就輸 Trigger the bomb** — open party / group play on one screen. No player names, no fuse, any number of callers take turns. Safe guesses shrink the live window and raise **安全過關 Safe calls**; whoever hits the secret (or lets the per-guess timer run out) triggers the bomb and loses the round.

Optional **per-guess timer**: custom duration in seconds (3–600) or minutes (1–10). In Defuse, timeout burns one fuse; in Pass the bomb and Trigger the bomb, timeout pops the bomb for the current caller.

Sound starts **muted** for hall projectors; unmute from the top bar (**音效開啟 Sound On**) — a soft confirmation chime verifies speaker volume. All SFX are synthesized with the Web Audio API (no audio files). Each mode has distinct end-of-round cues (Defuse fanfare / fizzle, Pass crackle–pop–wah vs dealer-win chime, Trigger party pop + reveal sting / timeout double-beep). Tapping **再玩一局** or **返回主頁** fades out any playing end SFX. AudioContext is unlocked on Sound On, start round, and keypad taps for iOS Safari.
