# Where's Wordo

A bustling, _Where's Waldo?_-inspired word-cloud arcade game where you spot valid English words hidden among gobbledygook, Markov pseudo-words, and common misspellings before they drift, collide, and fade away. For the player-facing arcade guide, see [COGNOTIK.md](./COGNOTIK.md).

## Quick Start

Requires **Node.js `>=20.11.0`** (zero build step, zero runtime dependencies):

```bash
./setup   # verify Node.js & install dev tooling
./serve   # play locally at http://localhost:8080
./test    # run fast unit tests (node --test)
./check   # format, lint, ThemeCAD, Tartlet, test coverage & standalone build
```

## First 5-Minute Tweaks

- **Add new tricky misspellings:** Edit `src/words/misspellings.js` to add `{ word, typos, hint }` pairs.
- **Tune stage physics & pacing:** Edit `src/config/stages.js` (drift speed, rotation, collisions, wind gusts) or `src/config/difficulties.js`.
- **Customize themes:** Edit `theme.themecad.js` and re-run `node .themecad/themecad.mjs theme.themecad.js`.
- **Remix the soundtrack:** Edit `audio/soundtrack.tartlet` and validate with `npm run check:audio`.

## Project Map

- `index.html`, `style.css` — Responsive shell, HUD, modals, and `<cognotik-game-bar>` clearance.
- `src/words/` — Curated valid pools, misspellings table, ~50k exclusion dictionary, Order-3 Markov generator, and decoy engine.
- `src/engine/` — Seeded PRNG, word entities, 2D SAT OBB collision physics, scoring & True/False synergy, powerups, spawner, and headless `GameState`.
- `src/render/` — Offscreen storybook backdrops, Canvas 2D word-cloud renderer, and particle VFX.
- `src/audio/` & `audio/` — Tartlet adaptive 3-layer soundtrack, procedural Web Audio SFX, and `cognotik:audio` sync.
- `tests/` — Headless `node --test` unit test suite.

## Self-Hosting a Fork on GitHub Pages

1. Fork this repository on GitHub.
2. Go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push any commit to `main` — `.github/workflows/pages.yml` builds `STANDALONE=1 ./build` and publishes automatically.

## Contributing & License

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [LICENSE](./LICENSE).
