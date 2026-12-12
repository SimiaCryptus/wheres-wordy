# Where's Wordo — Detailed Design & Implementation Plan

> **Game ID:** `wheres-wordy`  
> **Title:** Where's Wordo  
> **Category:** Word / Arcade / Visual-Search Puzzle  
> **Tech Stack:** Static ESM (Zero-Build, Zero Runtime Dependencies) · HTML5 Canvas 2D · ThemeCAD (OKLCH) · Tartlet Procedural Audio  
> **Standards Alignment:** [`docs/game-standards.md`](../../docs/game-standards.md) · [`docs/ux-standards.md`](../../docs/ux-standards.md) · [`docs/dev-experience.md`](../../docs/dev-experience.md) · [`docs/theme-standardization-strategy.md`](../../docs/theme-standardization-strategy.md)

---

## 1. Vision & Core Concept

**Where's Wordo** is a bustling, crowd-scene word-spotting arcade game stylistically inspired by _Where's Waldo?_. Instead of searching a busy illustration for a single striped traveler, the player scans a living, crowded **word cloud** packed with decoys, typos, and gibberish to spot and collect the **valid English words** before they fade back into the crowd.

### Core Design Pillars (from [`idea.md`](./idea.md))

1. **Crowd-Scene Word Cloud Aesthetic:** Dense, playful, storybook-styled typography arranged like a bustling page — varied sizes, badges, subtle tilts, and a magnifying-glass loupe cursor, with occasional red-and-white-striped **"Wordy"** bonus targets peeking out of the crowd.
2. **Escalating Linguistic Camouflage:** Easy stages pit crisp everyday words against obvious **gobbledygook** (`QXJZP`, `BLORFT`); intermediate stages introduce pronounceable **pseudo-words** (`STRALICK`, `PLORVEN`); harder stages deploy **common English misspellings** (`DEFINATELY`, `SEPERATE`, `ACCOMODATE`) that test sharp proofreading instincts.
3. **Pop-Up & Fade-Out Lifecycle:** Words pop into the cloud, linger for a finite window with a readable fade-warning phase, and disappear — creating continuous scanning tension against a stage timer and quota.
4. **High-Stakes Precision (Negative Points):** Clicking a decoy or misspelling deducts points and breaks streaks, preventing mindless tapping and rewarding genuine word recognition.
5. **Concurrent True/False Synergy & Powerups:** Sustaining streaks — and especially landing **concurrent True + False matches** (collecting a valid word while actively red-pen striking a decoy, or catching a valid/misspelling twin pair) — charges and drops tactile powerups and score multipliers.
6. **Kinetic Word Physics:** In later stages, words come alive — drifting across the page, gently rotating, and **elastically colliding** with one another using 2D oriented bounding-box (OBB) physics.

---

## 2. Gameplay Loop & Core Mechanics

### 2.1 Primary & Secondary Player Actions

To make the game immediately intuitive with one tap/click while unlocking a high-skill "concurrent false/true match" ceiling, every word in the cloud supports two complementary interactions:

| Action                           | Desktop Input                  | Touch / Mobile Input                                      | Correct Target                                                                                  | Wrong Target                                                                                  |
| :------------------------------- | :----------------------------- | :-------------------------------------------------------- | :---------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------- |
| **Collect (True Match)**         | Left-click                     | Tap                                                       | **Valid word** → `+Points`, streak +1, green ink-stamp `✓`                                      | **Decoy / Misspelling** → **Negative points**, streak reset, red `✗` wobble + correction hint |
| **Red-Pen Strike (False Match)** | Right-click (or `Shift`+Click) | Quick swipe across word _or_ optional Red-Pen toggle pill | **Decoy / Misspelling** → Clears clutter, small bonus `+25`, builds False-Match & Synergy meter | **Valid word** → **Negative points**, streak reset, red `✗` ("That was a real word!")         |

> **Accessibility & 1-Button Viability:** A casual or mobile player can play the entire game purely by tapping **valid words** (never touching Red-Pen Strike) and still win every stage and earn streak powerups. Using **Red-Pen Strike** is an optional skill layer that declutters busy crowds and unlocks the highest **Concurrent True/False Synergy** bonuses.

### 2.2 Word Lifecycle (Pop-In → Active → Warning → Fade-Out)

Each spawned word entity progresses through four deterministic phases driven by its `ageMs` and `lifetimeMs`:

1. **Pop-In (`0..220ms`):** Spring overshoot scale (`0.2 → 1.08 → 1.0`), opacity `0 → 1`, subtle paper-pop SFX. Interactive immediately after `100ms` so fast players are never dropped.
2. **Active (`220ms .. 75%` of lifetime):** Full opacity (`1.0`), crisp readability, normal motion/physics. Clicking during the first `35%` of lifetime awards a **"Fresh Catch!" (`1.25×`–`1.5×`)** speed bonus.
3. **Fade Warning (`75% .. 100%` of lifetime):** Opacity eases from `1.0 → 0.25`, a thin shrinking progress underline (or subtle dotted outline) indicates remaining time, and valid words give a gentle visual pulse in their final `1.0s` so the player has a fair chance to snatch them.
4. **Expired (`> 100%`):** Word dissipates with a tiny ink-puff particle.
   - If a **decoy** expires: silent cleanup.
   - If a **valid word** expires uncollected: subtle ghost-rise animation (`missed` counter increments, resets perfection streak; in Endless mode, deducts 1 Focus pip).

### 2.3 Spawner Pacing & Fairness Invariants

The `WordSpawner` enforces strict invariants so the board never feels unfair or dead:

- **Valid-Word Floor:** At least **2 valid words** (and `25%–38%` of active entities) are guaranteed to be on screen at any time. If the player clears all active valid words, the spawner immediately schedules a replacement within `250ms` (awarding a **"Clean Sweep +150"** micro-bonus!).
- **Population Cap:** Dynamically scaled by stage, difficulty, and viewport area (`14–22` words on phone portrait, `22–42` words on desktop) so words never become microscopic or unreadable.
- **No-Overlap Spawning:** Candidate spawn positions are sampled (up to 16 attempts) against existing OBBs with padding (`14px`) and HUD safe margins.
- **No Duplicate Active Words:** Never spawn two identical strings simultaneously (unless deliberately spawning a **Twin Contrast** pair of `valid` + `misspelling`, e.g., `SEPARATE` and `SEPERATE`).

### 2.4 Scoring, Negative Points & Concurrent Match Synergy

#### Base Scoring & Penalties

| Event                                  | Formula / Value (Standard Difficulty)                               | Notes                                                                                                                                   |
| :------------------------------------- | :------------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------- |
| **Valid Word Collected**               | `(100 + 15 × word.length) × speedMult × streakMult × doubleInkMult` | `speedMult` = `1.5×` (< 25% age), `1.25×` (< 50%), `1.0×` otherwise                                                                     |
| **Golden "Wordy" Collected**           | `2.5×` base valid score + instant random powerup                    | Rare striped-badge valid word (spawns every 25–35s or on high combo)                                                                    |
| **False Positive (Clicked Decoy)**     | **`-125` pts** (`-75` Easy, `-175` Hard, `-250` Expert)             | Score floors at `0` in Campaign/Classic; can show negative delta `-125` floating popup. Resets streak unless **Spell Shield** is active |
| **False Negative (Struck Valid Word)** | **`-125` pts** (same tier penalty as false positive)                | Prevents blind right-click spamming                                                                                                     |
| **Decoy Red-Pen Struck**               | `+25` pts + clears screen clutter                                   | Contributes to Concurrent Synergy window                                                                                                |

#### Concurrent True/False Match Bonuses & Powerup Triggers

To directly realize _"concurrent false/true matches provide powerups and bonuses"_, the `ComboManager` tracks three overlapping match windows:

1. **Rapid Burst (Concurrent True Matches):** Collecting **2 valid words within `1.5s`** triggers **`Double Catch! (+100)`**; **3 within `2.4s`** triggers **`Triple Sweep! (+250)`** and charges `+35%` of the Powerup Gauge.
2. **True/False Synergy (Concurrent True + False Match):** Landing a **Valid Collect** and a **Decoy Red-Pen Strike** within **`2.0s`** of each other (in either order) triggers **`Sharp Eye Sync! (+150)`** and charges `+45%` of the Powerup Gauge.
3. **Twin Contrast Match (Signature Bonus):** When a valid word and its curated misspelling twin are both on screen (e.g., `DEFINITELY` and `DEFINATELY`), collecting the valid one _and_ striking its misspelled twin within `3.0s` triggers **`Twin Contrast! (+300)`** and **immediately drops a Powerup**.
4. **Consecutive Streak Milestones:** Every **5 consecutive accurate matches** (True or False, zero errors) increments the **Streak Multiplier** (`1× → 1.5× → 2× → 3× → 4× max`) and fills the Powerup Gauge to `100%`.

### 2.5 Powerups (5 Distinct Tools)

When the Powerup Gauge reaches `100%` (or via a Twin Contrast / Golden Wordy catch), a powerup either activates immediately (in Arcade flow) or slots into a 1–3 slot hotbar (keys `1`–`3` / tap icon on mobile):

| Powerup             | Icon | Duration / Effect                                                                                | Strategic Use                         |
| :------------------ | :--- | :----------------------------------------------------------------------------------------------- | :------------------------------------ |
| **Time Freeze**     | `❄️` | `5.0s` — Halts all word movement, rotation, and fade timers                                      | Calmly scan a chaotic colliding crowd |
| **Decoy Purge**     | `🧹` | Instant — Red-pens and poofs `50%` of active decoys on screen                                    | Clears dense misspelling clutter      |
| **Loupe Spotlight** | `🔍` | `3.5s` — Gives every active valid word a subtle golden magnifying shimmer on its first 2 letters | Breaks tough misspelling deadlocks    |
| **Spell Shield**    | `🛡️` | Passive (1 charge) — Absorbs the next false-positive penalty (`0` lost points, keeps streak)     | Safety net during high multipliers    |
| **Double Ink**      | `✨` | `8.0s` — `2×` score on all matches + spawns a striped **Wordy** bonus word                       | High-score push during streaks        |

---

## 3. Linguistic Engine & Word Corpus Design

A word game lives or dies by **fairness**. Nothing ruins a word game faster than clicking a real English word and being penalized because the generator accidentally invented a valid word, or getting tripped up by an obscure UK/US spelling ambiguity.

### 3.1 Corpus Architecture (`src/words/`)

All word assets are local, zero-dependency, offline-safe, and compact (< 250 KB total):

1. **`src/words/validPools.js`** (Curated valid words grouped by linguistic tier):
   - **Tier 1 — Everyday (`~600` words, 4–7 letters):** Concrete, unmistakable, common words (`APPLE`, `BRIDGE`, `CANDLE`, `FOREST`, `GUITAR`, `PLANET`, `RIVER`, `TIGER`).
   - **Tier 2 — Standard (`~1,200` words, 4–9 letters):** Broad everyday vocabulary (`ANCHOR`, `BLANKET`, `COMPASS`, `HARVEST`, `JOURNEY`, `LANTERN`, `WHISPER`).
   - **Tier 3 — Tricky & Proofreader (`~500` words, 6–12 letters):** Frequently misspelled English words (`ACCOMMODATE`, `CALENDAR`, `CEMETERY`, `DEFINITELY`, `EMBARRASS`, `FLUORESCENT`, `GUARANTEE`, `MILLENNIUM`, `NECESSARY`, `OCCURRENCE`, `PRIVILEGE`, `RHYTHM`, `SEPARATE`, `VACUUM`).
   - **Tier 4 — Master (`~400` additional words, 6–13 letters):** Richer literary/academic words (`LABYRINTH`, `EPHEMERAL`, `SYMMETRY`, `PHOSPHORUS`, `SILHOUETTE`).
2. **`src/words/misspellings.js`** (Curated misspelling table, `~400+` entries):
   - Structure: `{ word: 'SEPARATE', typos: ['SEPERATE', 'SEPARETE', 'SEPRATE'], hint: 'a-r-a, not e-r-a' }`.
   - Enables both realistic Hard/Expert decoys, **Twin Contrast** spawns, and **post-mistake educational micro-tooltips** (`✗ SEPERATE → SEPARATE`).
3. **`src/words/exclusionDict.txt`** (Derived from `games/wordsearch/wordlist_medium.txt` — ~50,000 common English words + UK variants like `COLOUR`, `FAVOUR`, `THEATRE`, `CENTRE`):
   - Loaded once at boot into a `Set<string>` (`~400 KB` plain text, parses in `< 15ms`).
   - **Hard Invariant:** Every decoy produced by _any_ generator is checked against `exclusionDict`. If `exclusionDict.has(candidate)` is true, the candidate is immediately rejected and regenerated.
   - **Spelling Standard:** US English is the canonical valid standard; common UK variants are included in `exclusionDict` so they are **never** spawned as decoys (preventing unfair penalties for international players).

### 3.2 Four-Tier Decoy Generator (`src/words/decoyGenerator.js`)

| Decoy Type                           | Used In                  | Algorithm                                                                                                                                                                                                                                                                                                                                    | Examples                                          |
| :----------------------------------- | :----------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------ |
| **1. Gobbledygook**                  | Easy / Stage 1           | Weighted random letters biased toward illegal consonant clusters (`QX`, `ZR`, `BK`, `VT`, `PF`), odd vowel/consonant ratios, length `4–8`. Verified not in `exclusionDict`.                                                                                                                                                                  | `QXJZP`, `BLORFT`, `VNKWR`, `ZUMPQ`               |
| **2. Phonetic Pseudo-Word (Markov)** | Normal / Stages 2–3      | Lightweight Order-3 character Markov model (adapted from `games/wordsearch/src/markov/MarkovModel.js`) trained on Tier 1–2 words, generating pronounceable "jabberwocky" words with Levenshtein distance `≥ 2` from all valid words and absent from `exclusionDict`.                                                                         | `STRALICK`, `PLORVEN`, `BENDOL`, `CRAMBLEG`       |
| **3. Curated Misspellings**          | Hard–Expert / Stages 4–6 | Direct lookup from `misspellings.js`, optionally paired with its valid counterpart for **Twin Contrast** events.                                                                                                                                                                                                                             | `DEFINATELY`, `SEPERATE`, `ACCOMODATE`, `RECIEVE` |
| **4. Algorithmic Near-Miss Typos**   | Hard–Expert fallback     | Deterministic single-edit mutations on Tier 2–4 words: vowel confusion (`a↔e`, `i↔e`), double-letter drop/insertion (`OCCURED`, `UNTILL`, `TOMMOROW`), `ie↔ei` swap, or interior adjacent transposition (`FREIND`, `WIERD`). Strictly checked against `exclusionDict` (rejects accidental real words like `FORM`↔`FROM` or `ANGEL`↔`ANGLE`). | `CALENDER`, `TOMMOROW`, `NEIGHBER`, `BUILLDING`   |

---

## 4. Level Progression, Game Modes & Classic Mode

### 4.1 Campaign Progression (6 Handcrafted Stages)

Each stage introduces a clear visual backdrop theme, linguistic mix, and physics layer:

| Stage | Name                   | Linguistic Mix (Valid vs. Decoy)                    | Physics & Motion                                  | Timer / Quota      |
| :---- | :--------------------- | :-------------------------------------------------- | :------------------------------------------------ | :----------------- |
| **1** | **The Quiet Page**     | Tier 1 Simple vs. 100% Gobbledygook                 | Static pop-in/fade, gentle storybook tilt (`±8°`) | `60s` · `12` valid |
| **2** | **Paper Breeze**       | Tier 1–2 vs. 60% Gobbledygook / 40% Markov          | Gentle linear drift + soft viewport wall bounce   | `65s` · `15` valid |
| **3** | **Swirling Ink**       | Tier 2 vs. 70% Markov / 30% Light Misspellings      | Drift + slow rotation (`±18°/s`)                  | `70s` · `18` valid |
| **4** | **Bumper Press**       | Tier 2–3 vs. 40% Markov / 60% Misspellings          | Drift + rotation + **2D OBB elastic collisions**  | `75s` · `20` valid |
| **5** | **Proofreader's Rush** | Tier 3 Tricky vs. 90% Curated Misspellings          | Collisions + frequent **Twin Contrast** pairs     | `80s` · `22` valid |
| **6** | **Typo Tornado**       | Tier 3–4 Master vs. 100% Misspellings & Near-Misses | Collisions + periodic wind gusts + faster fade    | `90s` · `25` valid |

### 4.2 Game Modes

1. **Campaign (`?mode=campaign`, default):** Play through Stages 1–6 in order (or jump to any unlocked stage via `?stage=1..6`), earning 1–3 stars per stage based on score and accuracy.
2. **Endless Crowd (`?mode=endless`):** Continuous escalating waves with **5 Focus Hearts**. Missing a valid word or clicking a false positive costs 1 Heart (restorable every 15-word streak). Speed, decoy subtlety, and physics gradually ramp up indefinitely.
3. **Daily Crowd (`?mode=daily`):** Deterministic daily seeded challenge (`seed = YYYY-MM-DD`) combining Stage 4–5 rules so every player worldwide gets the exact same sequence of words, positions, and Twin Contrasts.
4. **Classic Mode (`?classic=1`, per [`docs/ux-standards.md`](../../docs/ux-standards.md) §6):**
   - **Concept:** **"Classic Static Page"** — strips away pop-in/fade-out timers, motion, rotation chaos, collisions, and powerups to deliver a pure, relaxed _Where's Waldo?_-style static word-cloud page.
   - **Rules:** Generates a full static crowd of `48–80` words (depending on difficulty) containing an exact count of hidden valid words (e.g., `12` on Standard). The player scans at their own pace (tracking elapsed time + accuracy, with negative points for false clicks) until every valid word is circled.
   - **UI:** Prominent 2-way `Signature | Classic` toggle on the Welcome Screen, matching toggle in Settings, and a crisp `CLASSIC` badge in the top-center HUD. High scores are stored in isolated `best:classic:<diff>` buckets.

### 4.3 Difficulty Presets (`?diff=easy|normal|hard|expert`)

| Difficulty                       | Summary Disclosure (shown in UI)                         | Decoy Mix Shift | Fade Lifetime | False Penalty | Motion Speed |
| :------------------------------- | :------------------------------------------------------- | :-------------- | :------------ | :------------ | :----------- |
| **Easy** (`Relaxed`)             | `Gobbledygook decoys · 7.5s fade · -75 penalty`          | +1 tier easier  | `7.5s`        | `-75`         | `0.7×`       |
| **Normal** (`Standard`, default) | `Mixed pseudo-words & typos · 5.5s fade · -125 penalty`  | Baseline        | `5.5s`        | `-125`        | `1.0×`       |
| **Hard**                         | `Common misspellings · 4.4s fade · -175 penalty`         | +1 tier harder  | `4.4s`        | `-175`        | `1.25×`      |
| **Expert** (`Master`)            | `Subtle typos · 3.6s fade · -250 penalty · fast physics` | Max subtlety    | `3.6s`        | `-250`        | `1.5×`       |

---

## 5. Physics, Collisions & Rendering Engine

### 5.1 2D OBB Collision System (`src/engine/physics.js`)

Because words are elongated rectangles (`width ≈ 3×–7× height`), circle-circle collisions create awkward empty gaps. Instead, each word has an **Oriented Bounding Box (OBB)** defined by `(x, y, halfW, halfH, angle)`:

- **Broadphase:** Axis-Aligned Bounding Box (AABB) overlap check computed from the rotated OBB corners. With `N ≤ 45` words, pairwise AABB pruning is `O(N²)` with `< 1,000` cheap float comparisons (`< 0.1ms/frame`).
- **Narrowphase (2D SAT):** Separating Axis Theorem tests the 4 unique edge normals (2 from box A, 2 from box B). Returns `{ collided, normal, depth, contactPoint }`.
- **Impulse Resolution:**
  - Positional separation (`percent = 0.8`, `slop = 0.5px`) prevents words from sticking or overlapping.
  - Elastic velocity impulse (`restitution = 0.78`) along the contact normal plus light angular impulse (`r × J / I`) so glancing collisions impart a playful, readable spin.
  - **Angular Velocity & Tilt Guardrails:** Clamp `|ω| ≤ 1.2 rad/s` and, when **Comfort Tilt** is enabled (default `ON` on mobile & `prefers-reduced-motion: reduce`), softly spring angles back within `[-28°, +28°]` so words never flip completely upside-down.
- **Wall Boundaries:** Soft elastic bounce against the playable arena rectangle (respecting top HUD height and bottom safe-area insets).
- **Fixed-Timestep Clamping:** `dt = Math.min(rawDt, 0.05)` seconds; automatically pauses on `document.visibilitychange` (`document.hidden === true`).

### 5.2 Canvas 2D Crowd Renderer (`src/render/crowdRenderer.js`)

- **Crisp High-DPI Scaling:** `dpr = Math.min(window.devicePixelRatio || 1, 2)`, observed via `ResizeObserver` on the playfield container so toggling `<cognotik-game-bar>` or rotating a phone rescales cleanly with zero stretching.
- **"Where's Waldo" Storybook Visual Language:**
  - **Procedural Backdrop Layer (Cached to Offscreen Canvas):** Subtle parchment/paper grain or blueprint grid, faint illustrated crowd silhouettes / tiny architectural doodles (bookshelves, bunting flags, clock gears, stars depending on stage) rendered at low contrast (`6%–10%` opacity) using ThemeCAD surface/border tokens so they enrich the atmosphere without hurting text legibility.
  - **Word Tiles / Badges:** Each word is rendered as a crisp typographic pill/ribbon/label with:
    - Varied font styles from a safe system serif/sans/slab stack (no external CDN fonts) and subtle size hierarchy (`16px–26px` CSS px).
    - High-contrast text (`≥ 7:1` WCAG AAA against its pill background via ThemeCAD tokens) with a subtle paper drop-shadow and thin ink border.
    - **Golden "Wordy" Target:** Features a playful red-and-white diagonal striped end-cap/pom-pom accent (Waldo homage!) while still requiring the player to verify it's a valid word.
    - **Fade Progress Bar:** A sleek 2px underline along the bottom of each word pill that shrinks during the final 25% of its lifetime.
  - **Feedback VFX (`src/render/particles.js`):**
    - Valid collect: Green/gold ink-stamp ring, `✓` pop, burst of confetti/ink dots, rising `+150` floating text.
    - False click: Red `✗` slash, brief horizontal shake (`180ms`), red `-125` floating text, plus a small non-blocking correction tag (`SEPERATE → SEPARATE`) that lingers `1.8s`.
    - Collision spark: Tiny 3-particle ink clack at the contact point (disabled under `prefers-reduced-motion`).
    - Magnifying-glass hover reticle on fine-pointer desktop devices (`@media (hover: hover)`).

### 5.3 Hit-Testing & Mobile Ergonomics

- Transform pointer `(clientX, clientY)` into canvas logical coordinates, then iterate words in **reverse draw order (top-most first)**.
- Transform point into each word's local frame by rotating `(px - wx, py - wy)` by `-angle` and testing against `(|lx| <= halfW + padX) && (|ly| <= halfH + padY)`.
- **Touch Target Floor:** On coarse pointers (`pointer: coarse`), automatically expand `padY` so every word's effective hit box is at least `44px` tall and `56px` wide, preventing frustrating near-misses on phones.

---

## 6. Visual Theming & Audio Architecture

### 6.1 ThemeCAD Integration (`theme.themecad.js`)

Follows [`docs/theme-standardization-strategy.md`](../../docs/theme-standardization-strategy.md) and `.agents/skills/cognotik-theme-alignment/SKILL.md`:

- **8 Canonical Core Themes (Required):** `mainMenu` (default dark), `newGame` (default light), `hardcoreMode` (WCAG AAA high-contrast), `synthwave`, `hydroZone`, `jungleBiome`, `questLog` (warm storybook parchment), `powerUp` (fresh mint/raspberry).
- **1 Tier C Signature Theme (Optional):** `storybook` — warm vintage illustrated-book cream paper (`L ≈ 95%`) with iconic Waldo crimson (`--color-brand`), cobalt ink (`--color-accent`), and charcoal typography.
- **14 Core UI Tokens + Game Tokens:** Emits all 14 canonical `--color-*` tokens plus game-specific canvas tokens (`--ww-pill-bg`, `--ww-pill-border`, `--ww-ink`, `--ww-valid`, `--ww-false`, `--ww-wordy-stripe-a`, `--ww-wordy-stripe-b`, `--ww-loupe`).
- **Zero-FOUC & Live Sync:** `theme-boot.js` runs synchronously in `<head>`, reading `?theme=` → `localStorage['cognotik:theme']` → `prefers-color-scheme`. `src/color/themeSync.js` listens to `cognotik:themechange` and `storage` events and updates Canvas palette caches live without reload.

### 6.2 Tartlet Procedural Soundtrack & Web Audio SFX (`audio/`)

Follows `.agents/skills/tartlet-game-audio/SKILL.md` and `docs/game-standards.md` Standard 7:

- **Soundtrack (`audio/soundtrack.tartlet`):** Multi-layer procedural soundtrack authored in Tartlet and validated via `node .tartlet/tartlet.mjs check` and `sanity`:
  - _Layer 1 (Calm Crowd):_ Playful pizzicato/marimba storybook pulse.
  - _Layer 2 (Momentum):_ Adds crisp snare brush & bassline when combo ≥ `2×` or stage ≥ 3.
  - _Layer 3 (Hurry / Frenzy):_ Bright lead & faster subdivision when timer < `15s` or **Double Ink** is active.
- **Zero-Asset SFX Engine (`src/audio/sfxEngine.js`):** Voice-budgeted Web Audio synthesizer with distinct, tactile sounds:
  - `validCatch(streak)`: Crisp marimba/bell chime ascending pentatonically with streak count.
  - `falsePenalty()`: Low comic woodblock buzz + paper crumple.
  - `redPenStrike()`: Quick dry-marker swoosh + crisp tick.
  - `synergyBurst()`: Warm major-9th arpeggio chime on Concurrent True/False Synergy or Twin Contrast.
  - `wordCollide(speed)`: Subtle muted typewriter/tile clack (rate-limited to max 4/sec so dense collisions never clip).
  - `powerupActivate()`, `stageClear()`, `timeWarningTick()`.
- **Shared Audio Sync (`src/audio/audioSync.js`):** Reads/writes `localStorage['cognotik:audio']`, respects `?mute=1` / `?sound=0` before first sound, unlocks `AudioContext` strictly on user gesture, syncs bidirectionally with `<cognotik-game-bar>` via `cognotik:audiochange`, and suspends cleanly on `visibilitychange`.

---

## 7. UI, HUD, Accessibility & Cognotik Standards

### 7.1 Viewport & Layout Geometry

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ [⚄ Games]  │   Score: 1,450   Found: 9/15   0:42   2×   │ ❚❚  ↻  ⚙  🔊  ? │
│ (112px L)  │        (Top-Center Live Telemetry)         │ (Top-Right Utils)│
├────────────────────────────────────────────────────────────────────────────┤
│                                                                            │
│                      ANIMATED WORD CLOUD PLAYFIELD                         │
│                    (Canvas 2D · ≥ 80% desktop height,                      │
│                       ≥ 65% mobile portrait height)                        │
│                                                                            │
├────────────────────────────────────────────────────────────────────────────┤
│     [ ❄️ (1) ]  [ 🧹 (2) ]  [ 🔍 (3) ]   │   [ 🖍 Red Pen: OFF ] (mobile)  │
└────────────────────────────────────────────────────────────────────────────┘
```

- **Top-Left Clearance:** `.topbar` uses `padding-left: max(12px, var(--cognotik-safe-left, 0px))` so the collapsed `<cognotik-game-bar>` pill never overlaps telemetry.
- **Full Viewport:** `.app-shell` uses `height: calc(100vh - var(--cognotik-bar-height, 0px)); height: calc(100dvh - var(--cognotik-bar-height, 0px));` with `env(safe-area-inset-*)` on all edge-pinned bars.
- **No Persistent Gameplay Title:** `<h1>Where's Wordy?</h1>` appears _only_ on the dismissible Welcome Overlay and Help Modal — never in the active gameplay topbar.
- **No Legacy Hub Links:** Zero `Home` / `All Games` / `a[href="/"]` links inside game HTML.

### 7.2 Screens & Modals

1. **Welcome Overlay:** Title, crisp 1-sentence hook, Mode selector (`Campaign` | `Endless` | `Daily`), `Signature | Classic` segmented toggle with 1-line subtitle, Difficulty picker with transparent parameter summary, and primary **`Play`** CTA (`Enter`/`Space`). Skipped when `?autostart=1`.
2. **Pause Modal (`Esc` / `P`):** Displays current `(mode, stage, difficulty)` with `Resume`, `Restart`, `Settings`, and `Main Menu`.
3. **Settings Modal (`⚙`):** Organized into the 3 canonical sections:
   - _Gameplay & Rules:_ Mode, Classic toggle, Difficulty, Stage, Seed input + Copy Share Link, `Reset to Defaults`.
   - _Controls & Comfort:_ Comfort Tilt limit (`±28°`), Red-Pen touch mode (`Swipe` / `Toggle Button` / `Off`), Reduced Motion override.
   - _Audio & Visuals:_ Master Mute, Music, SFX, Volume slider, Theme swatch picker, Synth drawer toggle.
4. **Help & Controls Modal (`?` / `F1`):** Visual legend of Valid vs. Decoy examples, Concurrent True/False Synergy explanation, Powerup guide, and full keyboard/touch shortcut table.
5. **Stage Clear / Round Over Modal:** Outcome (`Stage Clear!`, `New Best!`, `Time's Up`), star rating, Score vs. Personal Best (isolated by `(mode, classic, difficulty)`), Accuracy %, Longest Streak, Missed/Misspelled Review list (shows up to 5 words you tripped on with their correct spelling!), and `Next Stage` / `Play Again` / `Share Setup` buttons.

### 7.3 Keyboard & Accessibility Contract

- **Canonical Shortcuts:** `Esc` (close modal / pause), `P` (pause), `R` (restart with confirmation if >15s in), `?` / `F1` (help), `M` (mute), `Enter`/`Space` (start/confirm), `1`–`3` (trigger powerup slots), `Tab` / `Arrow` keys + `Enter` (collect) / `Backspace` (red-pen strike) for full keyboard accessibility!
- **Input-Focus & Browser Shortcut Guards:** Ignore single-key shortcuts inside `<input>`/`<select>` and whenever `ctrlKey || metaKey || altKey` is pressed; never bind `Alt+G`.
- **ARIA & Screen-Reader Hygiene:** `role="dialog" aria-modal="true"` on modals, visible `:focus-visible` outlines using `var(--color-brand)`, `aria-live="polite"` status region for score/powerup announcements, and full `@media (prefers-reduced-motion: reduce)` compliance.

### 7.4 Linkable URL Parameters (`src/util/urlSettings.js`)

| Param       | Values                                   | Default (Omitted) | Notes                                                 |
| :---------- | :--------------------------------------- | :---------------- | :---------------------------------------------------- |
| `mode`      | `campaign` \| `endless` \| `daily`       | `campaign`        | Clamped to allowlist                                  |
| `classic`   | `1`                                      | omitted (`0`)     | Activates Classic Static Page mode                    |
| `diff`      | `easy` \| `normal` \| `hard` \| `expert` | `normal`          | Difficulty preset                                     |
| `stage`     | `1`–`6`                                  | `1`               | Campaign stage number                                 |
| `seed`      | alphanumeric string (`≤ 32` chars)       | random / date     | Deterministic PRNG seed                               |
| `autostart` | `1`                                      | omitted           | Skips Welcome Overlay (useful for E2E & shared links) |

Preserves unrelated parameters (`?theme=`, `?mute=`, `?sound=`) and uses `history.replaceState` for incremental edits.

---

## 8. File & Module Structure

```text
games/wheres-wordy/
├── index.html                  # App shell, HUD, modals, zero-FOUC theme-boot
├── style.css                   # Responsive layout, 100dvh, safe-areas, ThemeCAD vars
├── theme.themecad.js           # OKLCH palette source (8 Canonical + Storybook)
├── tokens.css                  # Generated by ThemeCAD
├── themes.js                   # Generated by ThemeCAD
├── theme-boot.js               # Synchronous zero-FOUC boot script
├── entry.json                  # Cognotik catalog metadata
├── COGNOTIK.md                 # Player-facing arcade guide (60–180 lines, zero jargon)
├── README.md                   # Developer/forker Quick Start & project map
├── CONTRIBUTING.md             # Contributor & remix guide
├── LICENSE                     # MIT License
├── package.json                # Standard DX scripts (setup/serve/build/test/check)
├── setup / serve / build / test / check  # Executable root lifecycle scripts
├── eslint.config.js            # ESLint v9 flat config
├── .prettierrc.json / .prettierignore / .editorconfig / .gitattributes / .nvmrc
├── logo.svg / favicon.svg / favicon-32.png / apple-touch-icon.png / icon-*.png
├── manifest.webmanifest        # Standalone PWA manifest
├── catalog-display.js          # Optional 3D/canvas catalog background decoration
├── audio/
│   └── soundtrack.tartlet      # Adaptive 3-layer procedural soundtrack
├── .themecad/                  # Vendored ThemeCAD CLI
├── .tartlet/                   # Vendored Tartlet CLI
├── vendor/                     # Vendored <tartlet-player> runtime
├── scripts/
│   └── build.mjs               # Standalone dist/ builder (handles STANDALONE=1)
├── src/
│   ├── main.js                 # App bootstrap, lifecycle, RAF loop, visibilitychange
│   ├── config/
│   │   ├── stages.js           # 6 Campaign stage definitions & Classic presets
│   │   └── difficulties.js     # Easy/Normal/Hard/Expert parameter tables
│   ├── words/
│   │   ├── validPools.js       # Tier 1–4 curated valid word lists
│   │   ├── misspellings.js     # Curated common misspellings + hints
│   │   ├── exclusionDict.txt   # ~50k English word safety filter (incl. UK variants)
│   │   ├── markovModel.js      # Lightweight Order-3 character Markov generator
│   │   └── decoyGenerator.js   # Gobbledygook, Markov, Misspelling, Near-Miss engines
│   ├── engine/
│   │   ├── prng.js             # Seeded mulberry32 PRNG + string hashing
│   │   ├── wordEntity.js       # Word model (lifecycle, OBB geometry, badge style)
│   │   ├── physics.js          # 2D SAT OBB collisions, impulse resolution, walls
│   │   ├── spawner.js          # Fair pacing, Twin Contrast & Golden Wordy spawner
│   │   ├── scoring.js          # Points, negative penalties, streaks, concurrent synergy
│   │   ├── powerups.js         # 5 powerup effects & hotbar state
│   │   └── gameState.js        # Deterministic headless game state machine
│   ├── render/
│   │   ├── crowdRenderer.js    # Canvas 2D word pills, Waldo badges, loupe reticle
│   │   ├── backdropRenderer.js # Cached offscreen procedural storybook backdrops
│   │   └── particles.js        # Ink stamps, floating scores, correction tags, confetti
│   ├── audio/
│   │   ├── audioSync.js        # cognotik:audio localStorage & event sync
│   │   ├── audioManager.js     # Tartlet player controller & adaptive layer mixer
│   │   └── sfxEngine.js        # Zero-asset Web Audio procedural SFX
│   ├── color/
│   │   └── themeSync.js        # cognotik:theme sync + Canvas token cache
│   ├── ui/
│   │   ├── hudController.js    # Topbar telemetry, powerup bar, red-pen toggle
│   │   ├── modalController.js  # Welcome, Pause, Settings, Help, Round Over modals
│   │   └── inputController.js  # Unified pointer, swipe-to-strike, keyboard nav
│   └── util/
│       ├── urlSettings.js      # Query param encode/decode/clamp preserving shell keys
│       └── storage.js          # Per-(mode, classic, diff) high scores & local prefs
├── tests/
│   ├── prng.test.js            # Seed determinism
│   ├── decoyGenerator.test.js  # 0% dictionary collision invariant across 5,000 samples
│   ├── physics.test.js         # SAT OBB overlap, separation, bounce, tilt clamping
│   ├── scoring.test.js         # True/False scoring, negative points, concurrent synergy
│   ├── gameState.test.js       # Stage progression, Classic mode, powerups, pause/resume
│   └── urlSettings.test.js     # Param parsing, clamping, default omission
├── e2e/                        # Playwright smoke & @cognotik/e2e-demo-kit narrated demos
└── .github/workflows/
    ├── ci.yml                  # Runs ./check on PRs & pushes
    └── pages.yml               # Auto-publishes forks to GitHub Pages
```

---

## 9. Testing & Verification Strategy

### 9.1 Fast Unit Tests (`./test`, target `< 5s`, `≥ 60%` line coverage)

All game logic (`src/words/*`, `src/engine/*`, `src/util/*`) is decoupled from DOM/Canvas so `node --test` can verify it headlessly:

1. **Zero-False-Decoy Stress Test:** Generate 5,000 decoys across all 4 generators (Gobbledygook, Markov, Curated Misspellings, Algorithmic Near-Miss) and assert `0` appear in `exclusionDict`.
2. **Determinism Test:** Same `(seed, mode, stage, diff)` produces identical spawn sequences and positions.
3. **Physics & Hit-Test Verification:** SAT OBB detects rotated overlaps accurately, separates overlapping words, conserves momentum direction, respects wall bounds, and maps rotated pointer coordinates accurately.
4. **Scoring & Synergy State Machine:** Verifies valid score + speed bonus, negative points on false positives/negatives, Spell Shield absorption, Rapid Burst, Concurrent True/False Synergy (`≤ 2.0s` window), Twin Contrast bonus, and Powerup Gauge triggers.
5. **Classic Mode & URL Settings:** Verifies `?classic=1` spawns a static non-fading board with exact valid count, URL clamping rejects garbage inputs, and `?theme=` / `?mute=` are preserved.

### 9.2 Browser & Standards Verification

- **Playwright E2E Smoke (`e2e/`):** Boots game via local server, asserts zero console/page errors, verifies Welcome → Play → Valid Click → False Click penalty → Pause (`Esc`) → Classic Mode (`?classic=1`) → Theme switch → Mobile viewport (`390×844`) clearance with `<cognotik-game-bar>`.
- **Narrated Demo Series (`@cognotik/e2e-demo-kit`):** 3–4 short narrated episodes covering (1) Finding Valid Words vs. Gobbledygook, (2) Misspellings & Concurrent True/False Powerups, (3) Colliding Word Physics & Classic Mode.
- **Catalog Gates (from parent repo):**
  - `./check` inside `games/wheres-wordy` (Prettier, ESLint, ThemeCAD `--strict`, Tartlet `check` + `sanity`, unit tests with coverage, `STANDALONE=1 ./build`).
  - `npm run standards:check` and `npm run dx:check` from the parent `Games` repository.

---

## 10. Phased Implementation Roadmap

### Phase 1 — Repository Scaffold, DX Tooling & Word Engine

- Create project structure, `package.json`, executable root scripts (`./setup`, `./serve`, `./build`, `./test`, `./check`), ESLint/Prettier configs, `.gitattributes`, `.editorconfig`, `.nvmrc`, `LICENSE`.
- Author `src/words/` (`validPools.js`, `misspellings.js`, `exclusionDict.txt`, `markovModel.js`, `decoyGenerator.js`) and `src/engine/prng.js`.
- **Exit Gate:** `decoyGenerator.test.js` passes 5,000-sample zero-collision stress test.

### Phase 2 — Headless Simulation, Physics & Scoring Core

- Implement `wordEntity.js`, `physics.js` (2D SAT OBB collision & wall bounce), `spawner.js` (fairness floor, Twin Contrast, Golden Wordy), `scoring.js` (negative points, streaks, concurrent True/False synergy), `powerups.js`, and `gameState.js` (Campaign, Endless, Daily, Classic).
- **Exit Gate:** All engine unit tests pass (`./test --coverage` ≥ 70% on `src/engine/` and `src/words/`).

### Phase 3 — Canvas 2D Storybook Renderer & Interactive Playfield

- Build `backdropRenderer.js`, `crowdRenderer.js` (typographic pills, Waldo striped Wordy badge, fade underlines, magnifying-glass reticle), and `particles.js` (ink stamps, floating scores, misspelling correction tags).
- Wire `inputController.js` (unified pointer events, rotated OBB hit-testing with 44px mobile floor, right-click & swipe Red-Pen Strike, full keyboard navigation).
- **Exit Gate:** Playable end-to-end in `./serve` across all 6 stages and Classic mode.

### Phase 4 — ThemeCAD Palettes & Tartlet Adaptive Audio

- Vendor `.themecad/`, `.tartlet/`, and `vendor/tartlet-player.js`.
- Author `theme.themecad.js` (8 Canonical Core + `storybook` signature theme), generate `tokens.css` & `themes.js`, wire `theme-boot.js` and `src/color/themeSync.js`.
- Author `audio/soundtrack.tartlet` (3 adaptive layers), `sfxEngine.js`, `audioManager.js`, and `audioSync.js`.
- **Exit Gate:** `npm run solve:theme` and `npm run check:audio` pass with zero warnings; live theme & audio sync verified.

### Phase 5 — Full UX Chrome, Modals, Mobile Polish & URL Settings

- Build `index.html` and `style.css` with `100dvh`, `safe-area-inset-*`, `--cognotik-safe-left`, and responsive desktop/tablet/mobile layouts.
- Implement Welcome, Pause, Settings (3 sections), Help (`?`), and Round Over (with Misspelled Review list) modals + `urlSettings.js` + `storage.js`.
- **Exit Gate:** Zero layout overlap with `<cognotik-game-bar>` in collapsed and expanded states on desktop (`1280×720`) and phone (`390×844`).

### Phase 6 — Branding, Docs, CI & Catalog Integration

- Design representative `logo.svg` (magnifying glass over a playful word-crowd emblem with Waldo stripes) and generate `favicon.svg` + PNG PWA icons (`favicon-32.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `maskable-512.png`), plus `manifest.webmanifest` and `catalog-display.js`.
- Write `entry.json`, player-facing `COGNOTIK.md`, developer-facing `README.md`, `CONTRIBUTING.md`, and `.github/workflows/{ci,pages}.yml`.
- Build Playwright E2E smoke tests and `@cognotik/e2e-demo-kit` narrated demo suite.
- Run `./check`, `npm run manifest:build`, `npm run game-bar:apply`, `npm run standards:check`, and `npm run dx:check`.
- **Exit Gate:** Green across all game-level and parent-catalog checks.
