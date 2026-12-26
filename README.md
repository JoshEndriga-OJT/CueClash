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

## Modes
- **Solo:** no enemies; clear as many balls as you can. Best score is saved.
- **PvP:** you against 1 bot.
- **PvPvP:** free-for-all with 2 bots; each attack hits a random opponent.
- **PvP+P:** 2 bots attack only you.

Enemies are bots (there is no server, so no online play). Versus matches are 3 rounds.

## Rules
- Slide a ball towards a neighbour (or tap two, or arrow keys + Enter) to line up 3+.
- Every cleared pattern scores 100 points per ball, cascades included. Highest score wins the round.
- A match made by your swap fires `max(0, n - 2)` black balls at an enemy. There is no limit.
- Target cells are random, never ones that would make 3 black in a line.
- Cushion: each black ball received fills one of 16 slots. When full, half the black balls on that
  table turn back into coloured balls, and the meter starts again. Bots have it too.
- Black balls cannot be swapped. They move only by falling, and clear if they fall into a line.
- A round ends after 60 s or when someone has no legal swap.
- Shots by pattern size: 3 cue ball, 4 fireball, 5 lightning, 6+ nova.

## Difficulty
0.01 (easiest) to 5.00 (hardest) sets the bots' mistake chance (50% to 10%) and speed (5 s to 1.4 s per turn).
With "Adjust after each round" on, a streak of losses in the last 3 rounds raises it by 0.25 and a streak of wins
lowers it. See `botSkill()` and `adapt()` in `src/bot.ts`.

## Tuning
`src/main.ts`: round length. `src/bot.ts`: difficulty curve.
