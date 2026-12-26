# Chessnothic

Chessnothic is a local-first chess workspace with 10 computer opponents, pass-and-play, position analysis, post-game review, tactics puzzles, and a local game history library. The board, rules, clocks, audio synthesis, and chess engine all run in the browser. Completed matches can also be archived as PGN files in Cloudflare R2.

## Run locally

Requires Bun 1.4 or newer.

```sh
bun install
bun run dev
```

Open http://localhost:3000. The default board is ready for a move as White against Atlas (rated 600). Use the **Game** tab to switch modes, opponents, time controls, or sides. Set `CHESSNOTHIC_TITLE` in `.env.local` to customize the app title.

```sh
bun test
bunx tsc --noEmit
bun run lint
bun run build
bun run start
```

## Features

- **Board & visuals:** Near-black interface with soft violet accents, a beveled responsive board, smooth spring-tuned move/capture/flip animations (respecting `prefers-reduced-motion` and animation speed settings), and 4 redrawn SVG piece sets (**Classic**, **Flat**, **Neo**, **Obsidian**).
- **6 board themes:** **Obsidian** (`graphite`, default), **Emerald**, **Walnut** (subtle wood grain), **Slate**, **Moss**, and **Midnight** — each tuned for at least 4.5:1 coordinate contrast.
- **10 bots (250–2400):** `Pip`, `Atlas`, `Juno`, `Ember`, `Milo`, `Vesper`, `Sable`, `Orion`, `Thorne`, and `Nyx` with distinct styles, blunder/variety tuning, and opening theory depth. Ratings are relative targets within the app.
- **Persistent engine & MultiPV:** Single shared Web Worker using a custom fast board representation, transposition table, killer/history ordering, tapered evaluation, opening book, and streaming progressive depth updates (3 candidate lines in analysis/post-game review, 1 line live).
- **Game review:** Accuracy rings, interactive advantage graph, move classification badges (brilliant, great, book, best, excellent, good, inaccuracy, mistake, miss, blunder), key-moment stepper, commentary, and **Retry this move**. Completed games, reopened History games with PGN results, and Analysis games opened on the **Review** tab use the fast worker review.
- **Tactics puzzles & Puzzle Rush:** 87 CC0 Lichess puzzles (626–2213) validated with `chess.js`, theme filters, daily puzzle, hints, animated solution replay, Elo-style puzzle rating, streaks, and 3-/5-minute Puzzle Rush.
- **Local game history:** Keeps the latest 200 completed games in browser storage with bot win/draw/loss stats, streaks, search/filters, PGN copy/download, delete, and one-click reopen into Review.
- **Opening data:** 191 legal ECO opening entries with transposition matching (`src/data/openings.ts`, `src/utils/openings.ts`).
- **Procedural audio & preferences:** 4 sound packs (**Wood**, **Glass**, **Classic**, plus mute) with 13 synthesized cues, animation speed (**Off**, **Fast**, **Normal**, **Slow**), **Show legal moves**, **Auto-promote to queen** (hold Shift to pick manually), **Allow premoves**, **Confirm resignation**, coordinates, and eval bar toggles.

## Board & game controls

- Click a piece and destination, or drag with a mouse or finger.
- Right-click to highlight a square; right-drag to draw an arrow. Hold Shift for green, Alt for blue, or Ctrl for amber. Left-click clears marks.
- Left / Right step through moves; Home / End (or Up / Down) jump to the start or end; `F` flips the board.
- During a bot's turn, queue **chained premoves** (when **Allow premoves** is on); legality is checked sequentially after each reply.
- In Analysis mode, playing from an earlier move preserves the mainline as a variation branch chip rather than overwriting history.
- Takeback, Offer/Accept/Decline Draw, Claim Draw, and optional two-step Confirm Resign live in the **Moves** tab, alongside a polite `aria-live` spoken move announcer.
- **Threefold repetition** and the **50-move rule** are claimable draws; **fivefold repetition** and the **75-move rule** end the game automatically. Bots claim draws as soon as eligible.
- FEN loading rejects positions where the side to move could capture the king and strips unsupported castling rights.
- The **Share** tab copies FEN/PGN, downloads PGN, and loads FEN/PGN into Analysis. Links also support URL-encoded `?fen=...`.

## Cloudflare R2 archive

1. Create a private R2 bucket and a bucket-scoped API token with **Object Read & Write** permissions. Copy the S3 access key ID and secret access key. [Cloudflare R2 authentication](https://developers.cloudflare.com/r2/api/tokens/)
2. Copy `.env.example` to `.env.local` and set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`. Restart the server.
3. Finish a bot or pass-and-play match with at least one move. The result card shows archive status, and PGNs are uploaded to `games/<uuid>.pgn`.

The browser posts completed PGNs to `POST /api/games`. The server validates payloads and uploads via Bun's S3 client. Retries reuse the original object key with increasing delays, and localStorage quota checks never delete a game waiting to upload.

## Architecture

| Location | Responsibility |
| --- | --- |
| `src/app` | App Router layout, metadata, tokenized theme CSS, FEN links, and server-only R2 route |
| `src/components/board` | Pointer/keyboard input, chained premoves, promotion picker, animations, eval bar, and annotations |
| `src/components/pieces` | Tournament-proportioned SVG piece sets (`classic`, `flat`, `neo`, `obsidian`) |
| `src/components/player` | Player identity, bot piece badges, captured material, and timestamped clocks with urgency bars |
| `src/components/sidebar` | Setup, move list (variations, takeback, draw claims, announcer), share, and settings |
| `src/components/review` | Game Review panel, accuracy rings, EvalGraph, move badges, and MultiPV EngineLines |
| `src/components/puzzles` | Standalone puzzle board, trainer UI, daily puzzle, and Puzzle Rush |
| `src/components/history` | Local 200-game library, stats, search/filter, and Review loader |
| `src/data` | Verified 191-entry ECO opening catalog |
| `src/store` | Zustand stores for game lifecycle, variations, analysis, preferences, annotations, puzzles, library, and archive |
| `src/engine` | Persistent Web Worker client, fast custom board, search/TT/eval, opening book, bots, and review classification |
| `src/utils` | Chess/clock rules, opening matcher, themes, procedural audio engine, spoken move formatter, and archive helpers |
