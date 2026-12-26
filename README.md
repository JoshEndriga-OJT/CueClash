# Cue Clash

A billiard-ball match-3 duel: you against a bot. Static site (Vite + TypeScript, no runtime dependencies).

## Run

```bash
npm install
npm run dev      # local dev server
npm test         # rule and AI tests (Node 22.6+)
npm run build    # type-check, then output to dist/
npm run preview  # serve the built dist/
```

## Deploy to Vercel
Push this folder to a GitHub repo and import it at vercel.com/new. `vercel.json` already sets
the build command and output directory. After the import, every push deploys automatically.

## Rules
- Swap neighbouring balls (tap two, swipe, or arrow keys + Enter) to line up 3+.
- **Swap race:** one swap resolves at a time; the first valid one takes the table.
- **Intentional matches** (made directly by your swap) sabotage: `enemyBlack = max(0, n - 2)`.
  Cascades clear balls but send nothing.
- **Black 8-balls:** each one received fills 1 of 16 cushion slots. Matching 8-balls with a swap
  banks a **shield** that blocks incoming balls. It does not empty slots already filled.
- The table is 8 wide and 16 tall.
- A round ends when the 60 s timer runs out or when either side has no legal swap. The emptier
  cushion wins, then most balls cleared. A full cushion also ends the round as a loss.
- A match is 3 rounds.

## Adaptive bot
Starts with a 30% bad-swap chance. After each round, looks at the last 3 (at least 2):
all player losses lower it by 5 points (harder bot), all player wins raise it (easier bot),
clamped to 10-50%. Saved in `localStorage`.
The screen shows this as a tier: Beginner, Easy, Medium, Hard or Expert. See `adapt()` in `src/bot.ts`.

## Tuning
`src/main.ts`: round length, bot speed. `src/bot.ts`: difficulty limits.
