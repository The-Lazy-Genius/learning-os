# Security & privacy

Learning OS runs **entirely on your own machine** by default. Nothing is sent anywhere except to:

- **Ollama** on `localhost` (hints and the answer-bot), and
- **Supabase/Postgres**, only if you connect it in Settings.

## What stays local and is never committed

The `data/` folder (git-ignored) holds:

- learner names and their answers, hints and check-ins,
- the local practice databases,
- your Supabase connection string, if you saved one.

`.env*` files are git-ignored too. **Never commit `data/` or `.env.local`.**

## Built-in protections

- Learner SQL runs **read-only**: one statement, SELECT only, on a read-only SQLite file or inside a `READ ONLY` Postgres transaction with a 3-second timeout. Each topic gets its own Postgres schema (`lp_<topic>`).
- Answers never reach the browser before a question is solved; solo-round correctness is hidden until the end.
- Model-written hints pass a guard that blocks any hint that would give the answer away.
- Sign-in cookies are random, `httpOnly` and `SameSite=Lax`.

## Know before you share it

Learning OS is built to run on **one trusted computer** (a laptop you hand to learners). The facilitator pages (dashboard, learners, settings) have **no password**. Don't expose port 3000 to the internet or an untrusted network.

## Reporting a vulnerability

Please open a private security advisory on GitHub (Security → Report a vulnerability) instead of a public issue.
