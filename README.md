# Chessnothic

Chessnothic is a local-first chess workspace with computer opponents, pass-and-play, and position analysis. The board, rules, clocks, and engine run in the browser. Completed matches can be archived as PGN files in Cloudflare R2.

## Run locally

Requires Bun 1.4 or newer.

```sh
bun install
bun run dev
```

Open http://localhost:3000. The default board is ready for a move as White against Atlas. Use the Game tab to change the opponent, time control, or side and start another game. Set `CHESSNOTHIC_TITLE` in `.env.local` to change the app title. Next.js fetches Inter at build time and serves it with the app.

```sh
bunx tsc --noEmit
bun run lint
bun test
bun run build
bun run start
```

## Appearance

The interface uses a near-black palette with soft violet accents. Graphite is the default board palette. Select Graphite, Moss, Walnut, or Slate in **Settings → Board theme**. Board and piece choices are saved in the browser.

## Board controls

- Click a piece and then its destination, or drag it with a mouse or finger.
- Right-click to toggle a square highlight. Right-drag to draw an arrow. Shift selects green, Alt blue, and Ctrl amber. A left-click clears annotations.
- Left and Right step through moves. Home and End, or Up and Down, jump to the start or latest move. F flips the board.
- During the bot's turn, select one move to queue it. The game checks its legality after the bot moves.
- The Share tab copies the current FEN, copies or downloads the complete PGN, and loads a FEN or PGN into Analysis. A link can also include a URL-encoded `?fen=...` parameter.

## Cloudflare R2

1. Create a private R2 bucket and a bucket-scoped API token with **Object Read & Write** permissions. Copy the S3 access key ID and secret access key from the token setup page. [Cloudflare R2 authentication](https://developers.cloudflare.com/r2/api/tokens/)
2. Copy `.env.example` to `.env.local`. Set `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET`. Restart the Bun server after changing configuration.
3. Finish a bot or pass-and-play match with at least one move. The result card shows archive status. Check for the matching PGN under `games/<uuid>.pgn` in R2.

The browser posts a completed PGN to `POST /api/games`. The server validates it with chess.js and uploads it using Bun's S3 client. Retries reuse the original object key. If an upload fails or R2 is unconfigured, the pending record stays in browser storage and retries on reload or reconnection, or with **Retry** on the result card. The archive accepts completed played matches. Analysis positions can be exported from the Share tab. [Bun S3 client documentation](https://bun.com/docs/runtime/s3)

## Architecture and maintenance

| Location | Responsibility |
| --- | --- |
| `src/app` | Server-rendered layout, metadata, theme, FEN link handling, and the server-only R2 route |
| `src/components/board` | Pointer and keyboard input, move feedback, promotion, animation, and annotation overlay |
| `src/components/pieces` | Original SVG piece shapes and theme variants |
| `src/components/sidebar` | Setup, move history, sharing, and preferences |
| `src/components/player` | Player identity, captured material, and clocks |
| `src/store` | Zustand game lifecycle, clocks, annotations, preferences, engine results, and archive delivery |
| `src/engine` | Versioned-by-session Web Worker requests, bot profiles, evaluation, search, and review |
| `src/utils` | Chess rules and notation helpers, clock math, themes, audio, and PGN archive formatting |

chess.js validates each move and reconstructs review positions from the starting FEN and played moves. The live clock uses timestamps so browser timer throttling does not add time. Timed games start the clock with the first move. The history cursor can move independently of the live position. Analysis can branch from a historical position.

The worker uses iterative deepening, alpha-beta pruning, quiescence, capture ordering, and piece-square scoring. Bot ratings indicate relative difficulty within the app. Evaluation and postgame accuracy are estimates from the built-in engine. Opening detection uses the longest matching entry in the curated ECO table in `src/utils/chess.ts`.

When adding a feature, update its architecture entry or user-facing instructions here and run the checks above. For board changes, verify click and drag input, right-click annotations, promotion cancellation, and board flip at desktop and mobile widths. For archive changes, verify a completed game, a failed upload, and a successful retry with the same object key.

### Verification status

Offline checks covered strict TypeScript, ESLint, clock and chess rules, engine move generation, notation, and the R2 route with a mocked S3 client. The registry was unreachable in the build workspace, so those checks used cached dependencies and the chess.js 1.4.0 source with a temporary PGN parser for the tested inputs. A clean install, production build, browser interaction check, and live R2 upload still need verification in an environment with registry and font access, a local HTTP listener, and configured R2 credentials.
