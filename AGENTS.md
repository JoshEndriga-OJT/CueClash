# AGENTS.md

## Auto-push
After making changes to this repo, commit and push them to `main` without asking first.

1. Run `npm test` and `npm run build`. If either fails, fix it first. Never push a failing build,
   because `main` deploys to Vercel.
2. Commit with a short message that says what changed.
3. Run `git pull --rebase origin main`, then `git push origin main`. If the pull brought in new
   commits, repeat step 1 before pushing.

Never force-push. Never commit secrets, `node_modules` or `dist`. If a push or rebase fails,
report the error instead of working around it.

## Commands
- `npm install`: set up
- `npm run dev`: local server
- `npm test`: game rule and bot tests
- `npm run build`: type-check and build to `dist/`
