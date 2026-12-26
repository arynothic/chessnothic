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

Run `tsc` and `build` one after the other. A build regenerates type files that `tsc` reads, so running them together can fail with missing files.

## Features

- **Board & visuals:** Near-black interface with soft violet accents, a beveled responsive board, smooth spring-tuned move/capture/flip animations (respecting `prefers-reduced-motion` and animation speed settings), and 4 redrawn SVG piece sets (**Classic**, **Flat**, **Neo**, **Obsidian**).
- **6 board themes:** **Obsidian** (`graphite`, default), **Emerald**, **Walnut** (subtle wood grain), **Slate**, **Moss**, and **Midnight** — each tuned for at least 4.5:1 coordinate contrast.
- **10 bots (250–2400):** `Pip`, `Atlas`, `Juno`, `Ember`, `Milo`, `Vesper`, `Sable`, `Orion`, `Thorne`, and `Nyx` with distinct styles, blunder/variety tuning, and opening theory depth. Ratings are relative targets within the app.
- **Persistent engine & MultiPV:** Single shared Web Worker using a custom fast board representation, transposition table, killer/history ordering, tapered evaluation, opening book, and streaming progressive depth updates (3 candidate lines in analysis/post-game review, 1 line live).
- **Game review:** Accuracy rings, interactive advantage graph, move classification badges (brilliant, great, book, best, excellent, good, inaccuracy, mistake, miss, blunder), key-moment stepper, commentary, and **Retry this move**. Completed games, reopened History games with PGN results, and Analysis games opened on the **Review** tab use the fast worker review.
- **Tactics puzzles & Puzzle Rush:** 87 CC0 Lichess puzzles (626–2213) validated with `chess.js`, theme filters, daily puzzle, hints, animated solution replay, Elo-style puzzle rating, streaks, and 3-/5-minute Puzzle Rush.
- **Local game history:** Keeps the latest 200 completed games in browser storage with bot win/draw/loss stats, streaks, search/filters, PGN copy/download, delete, and one-click reopen into Review.
- **Opening data:** 191 legal ECO opening entries with transposition matching (`src/data/openings.ts`, `src/utils/openings.ts`).
- **Procedural audio & preferences:** 3 sound packs (**Wood**, **Glass**, **Classic**) and mute, 13 synthesized cues, animation speed (**Off**, **Fast**, **Normal**, **Slow**), **Show legal moves**, **Auto-promote to queen** (hold Shift to pick manually), **Allow premoves**, **Confirm resignation**, coordinates, and eval bar toggles.

## Board & game controls

- Click a piece and destination, or drag with a mouse or finger.
- Right-click to highlight a square; right-drag to draw an arrow. Hold Shift for green, Alt for blue, or Ctrl for amber. Left-click clears marks.
- Left / Right step through moves; Home / End (or Up / Down) jump to the start or end; `F` flips the board.
- During a bot's turn, queue **chained premoves** (when **Allow premoves** is on); legality is checked sequentially after each reply. The queue holds up to 10 moves, and one illegal move clears the rest.
- In Analysis mode, playing from an earlier move preserves the mainline as a variation branch chip rather than overwriting history. Select a chip to switch lines, or **Return to mainline**. Variations last until you open another game or reload.
- Takeback, Offer/Accept/Decline Draw, Claim Draw, and optional two-step Confirm Resign live in the **Moves** tab, alongside a polite `aria-live` spoken move announcer.
- Against a bot, a takeback returns to your previous turn and restores both clocks. In pass-and-play and Analysis it undoes one move. Finished bot and pass-and-play games cannot be taken back.
- Bots accept a draw when they are clearly worse, or when a long or simplified game is level. After a declined offer, wait six plies to offer again.
- **Threefold repetition** and the **50-move rule** are claimable draws; **fivefold repetition** and the **75-move rule** end the game automatically. Bots claim draws as soon as eligible.
- FEN loading rejects positions where the side to move could capture the king and strips unsupported castling rights.
- The **Share** tab copies FEN/PGN, downloads PGN, and loads FEN/PGN into Analysis. Links also support URL-encoded `?fen=...`.

## Review, puzzles & history

**Review.** Finish a game, or open one in Analysis, then select the **Review** tab.

- Click or drag on the advantage graph to move through the game. With the graph focused, use the arrow keys, Page Up / Page Down (10 plies), and Home / End.
- **Retry this move** appears on mistakes, misses, and blunders. It loads the position before the move; **Back to review** restores the full game.
- Select a move in **Engine lines** to preview that position on a small board.
- If engine data is unavailable, the panel falls back to a slower, shallow local check labeled **Quick estimate**. It never awards Brilliant or Great.

**Puzzles.** Click, drag, or use the arrow keys and Enter to play.

- Each puzzle counts once per attempt. A wrong move or **Show solution** lowers your rating and ends the streak.
- A solve after a hint earns about a quarter of the usual rating gain. Puzzles you have already solved do not change your rating.
- **Skip** keeps your rating but ends the streak.
- Any checkmate solves a puzzle, even if it is not the listed line.
- Puzzle Rush ends when time runs out or after three strikes. It does not affect your rating or streak.

**History.** Finished bot and pass-and-play games are saved automatically. Win, draw, and loss totals and streaks count bot games only.

### Browser storage

This data stays in `localStorage`. Clearing site data removes it.

| Key | Contents |
| --- | --- |
| `chessnothic-settings` | Preferences |
| `chessnothic-puzzles` | Puzzle rating, solved puzzles, streaks, and Rush records |
| `chessnothic-library` | The latest 200 games |
| `chessnothic-game:<uuid>` | Games waiting to upload to R2 |

## Cloudflare R2 archive

1. Create a private R2 bucket and a bucket-scoped API token with **Object Read & Write** permissions. Copy the S3 access key ID and secret access key. [Cloudflare R2 authentication](https://developers.cloudflare.com/r2/api/tokens/)
2. Copy `.env.example` to `.env.local` and set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`. Restart the server.
3. Finish a bot or pass-and-play match with at least one move. The result card shows archive status, and PGNs are uploaded to `games/<uuid>.pgn`.

The browser posts completed PGNs to `POST /api/games`. The server validates payloads and uploads via Bun's S3 client. Retries reuse the original object key, and localStorage quota checks never delete a game waiting to upload.

- **Network or storage errors** retry automatically up to six times, with delays that grow to at most five minutes. Reconnecting, reloading, or selecting **Retry** tries again.
- **Unconfigured R2** (503) is not retried on a timer. The game stays in browser storage until you reconnect, reload, or select **Retry**.
- **Rejected games** (most 4xx responses) stay in browser storage and are sent again only after a reload or **Retry**. The server rejects payloads over 64 KiB and results that contradict checkmate, stalemate, or insufficient material on the final board.

## Interface

Colors, type sizes, spacing, and easing curves are CSS custom properties at the top of `src/app/globals.css`. Use a token there before adding a literal value.

### Themes and pieces

- **Board theme:** add an entry to `boardThemes` in `src/utils/themes.ts`, and Settings lists it automatically. Check that `inkOnLight` and `inkOnDark` reach 4.5:1 on their squares, both plain and under `highlight`.
- **Piece set:** add a name to `pieceThemes` and a white and black finish to `finishes` in `src/components/pieces/Piece.tsx`. All sets share the same shapes; a finish sets the outline, seams, shading, and highlights.
- Settings are saved by key, so do not rename existing ones. The Obsidian board keeps the key `graphite` for this reason.

### Motion

| Motion | Duration at Normal speed |
| --- | --- |
| Piece slide | 210–300 ms, longer for longer moves |
| Drop or snapback | 130–280 ms, plus a 220 ms shake after an illegal drop |
| Captured piece fade | 170 ms |
| Board flip or new game | 260 ms |
| Evaluation bar | 460 ms |
| Tab indicator / panel | 320 ms / 180 ms |
| Dialog open / close | 260 ms / 150 ms |

- Piece and flip animations use the Web Animations API in `PieceLayer.tsx` and `Chessboard.tsx`, as does the promotion picker’s exit. Everything else is CSS in `globals.css`.
- **Animation speed** affects piece and flip animations only: Fast is 0.55×, Slow is 1.6×, and Off skips them.
- Animate `transform`, `translate`, `scale`, `rotate`, or `opacity`. With `prefers-reduced-motion`, movement becomes a short fade or is skipped.
- The spring curve is defined in both `globals.css` (`--ease-spring`) and `PieceLayer.tsx`. Change them together.
- A dragged piece is moved through a ref, not React state, so the board does not re-render on every pointer move.

### Layout

The board is sized from the window height, and the side panel scrolls on its own. At 1150 px and below, the navigation shows icons only. At 800 px and below, the board runs edge to edge, the evaluation bar becomes a strip above it, and navigation moves to the bottom.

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
| `src/engine` | Persistent Web Worker client, fast custom board, search/TT/eval, opening book, bots, and review classification (see [Engine](#engine)) |
| `src/utils` | Chess/clock rules, opening matcher, themes, procedural audio engine, spoken move formatter, and archive helpers |

### Opening helpers

`src/utils/openings.ts` matches by position, so transpositions are found. The app uses it to name openings; `nextBookMoves` and `searchOpenings` have no screen yet.

| Function | Returns |
| --- | --- |
| `identifyOpening(startFen, sanMoves)` | The deepest named opening reached, or `null` for custom starting positions |
| `matchOpening(startFen, sanMoves)` | The same opening with the ply where it was reached |
| `nextBookMoves(sanMoves)` | Catalog continuations, ordered by how many catalog lines use them |
| `searchOpenings(query, limit?)` | Matches by ECO code, name, plan, or move order |

When you add puzzles or openings, run `bun test`. It replays every line with `chess.js` and rejects illegal moves and duplicates.

## Data credits

- Puzzles come from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0).
- ECO codes and most opening names follow [lichess-org/chess-openings](https://github.com/lichess-org/chess-openings) (CC0). Plans and ideas are written for this app.

## Engine

The engine is plain TypeScript with no WebAssembly. `chess.js` is the rules authority for the app; the engine searches on its own board (`board.ts`) because `chess.js` generates moves too slowly to search deeply.

| File in `src/engine` | Responsibility |
| --- | --- |
| `useEngine.ts` | Starts bot moves, evaluations, and reviews from game state, and writes results to `useAnalysis` |
| `client.ts` | Owns the worker. Keeps only the newest request of each kind; replaces a worker that crashes or is silent for 10 seconds, and retries once |
| `engine.worker.ts`, `scheduler.ts` | Run bot moves first, then evaluations, then reviews. Searches pause about every 12 ms to check for new or cancelled requests |
| `protocol.ts` | Message types shared by the page and the worker |
| `search.ts`, `tt.ts` | Iterative-deepening search, MultiPV lines, bot move choice, and the transposition table |
| `board.ts`, `pieces.ts`, `eval.ts` | Move generation, hashing, SAN, exchange evaluation, and position scoring |
| `openingBook.ts` | 69 weighted opening lines, matched by position so transpositions count |
| `review.ts`, `classify.ts` | Analyze every position of a game, then label moves and calculate accuracy |
| `bots.ts` | The bot ladder and its tuning |

### Analysis data

`useAnalysis` (`src/store/analysis.ts`) exposes:

| Field | Contents |
| --- | --- |
| `evaluation` | `key`, `score`, and `depth` for the position on the board, updated after each depth |
| `pvLines` | Best lines with `score`, `depth`, `nodes`, `nps`, `bestMove`, `uci`, `san`, and `sanLine` |
| `thinking` | True while an evaluation or bot move is being calculated |
| `review` | `accuracy`, `evalSeries`, `classifications`, `counts`, and `keyMoments` |
| `reviewProgress` | 0 to 1 while a review runs, otherwise `null` |
| `error` | True if the engine failed after its retry. In a bot game, the bot then plays the first legal move |

- Scores are centipawns from White's side. Forced mates count down from ±30000; use `evaluationLabel` to display them.
- `ply` is the cursor position after a move, so it can be passed straight to `seek(ply)`.
- `bestMove` is a `{ from, to, promotion }` object. `pvLines` also has the same move as a `uci` string.
- Check `key` before showing `evaluation` or `review`, because either can belong to an earlier position.

### Move labels

Labels depend on the winning chances a move gives up, in percentage points:

| Label | Rule |
| --- | --- |
| Book | Every move so far is in the opening book |
| Best | The engine's first choice |
| Excellent / Good | Under 2 / under 5 |
| Inaccuracy / Mistake / Blunder | 5 or more / 10 or more / 20 or more |
| Brilliant | A sound sacrifice of at least 1.5 pawns, when no other move was already winning |
| Great | The best move, at least 15 points ahead of the second best |
| Miss | Returns the advantage from the opponent's mistake without ending up clearly worse than before it |

Brilliant, Great, and Miss are heuristics and will not always match other chess sites.

### Changing the engine

- **Bots:** edit `bots.ts`. Keep the list in ascending rating order with Atlas second, because the default opponent is `bots[1]`. Ratings are targets and have not been measured against human players.
- **Openings:** add a line of SAN moves to `openingBook.ts`. The tests check that every line is legal.
- **Draws:** the search returns no move once threefold repetition or the 50-move rule applies. `src/store/game.ts` must therefore claim the draw for a bot that is to move, or the bot will stall.
- **Move generation:** run `bun test src/engine` after any change to `board.ts`. The tests compare move counts with published reference values.
