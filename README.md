# Emberwild — Survive the Long Night

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/ghalydongdong/best-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/ghalydongdong/best-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

An original survival game for the make.fun **"Make the best survival game"** bounty.
You are alone in a wild valley with nothing but an axe. Gather by day, build before
dark, and hold out against the grey wolves that hunt at night.

The game is plain static files — no build step, no libraries, no network requests.
It plays offline in a desktop browser from its own files.

## Play it

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or simply open game/index.html in a desktop browser
```

## How to play

| Input | Action |
| --- | --- |
| **W A S D** / arrow keys | Move |
| **Mouse** | Aim |
| **Click / Space** | Swing the axe — chop pines (wood), mine boulders (stone), pick berry bushes, fight wolves |
| **E** | Eat berries (+22 hunger) |
| **R** | Eat meat (+48 hunger) |
| **1** | Build a campfire — costs 4 wood + 2 stone |
| **2** | Build a wall — costs 3 wood |

- **Day** is for gathering. **Dusk** is your warning. At **night** the valley goes
  dark and wolves come down from the hills — more of them every night.
- A **campfire** is the heart of survival: standing near it slows hunger, heals you,
  and wolves will circle its light instead of entering it.
- **Walls** block wolves (and you) — build a little fort around your fire.
- Killing a wolf earns **meat**. Eat, or starve: an empty hunger bar drains health.
- The game ends when your health reaches zero. Your score is nights survived,
  resources gathered and wolves slain.

## Layout

- `main.ts` — the hand-in program (Node 22): copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `vendor/makefun-game.ts` — make.fun's game library, copied from the kit unchanged.
- `game/` — the playable game: `index.html` plus ES modules under `game/src/`
  (`main.js` the engine, `world.js` the seeded valley, `audio.js` synthesized sounds).
- `screenshots/` — real renders of this game's own code, taken in a desktop browser.
- `serve.ts` — a tiny local static server for play-testing.

## License

MIT — see `LICENSE`.

---
<sub>Entered on [make.fun](https://make.fun/?ref=qz120252&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
