# Learning OS

**A tutor that gives fewer answers, so learners can work without it.**

Learning OS is an AI practice tool built around one question: *does the skill stay when the help leaves?* Learners practise with an AI assistant, then the assistant switches off and they're tested alone, right away and again days later. Half the learners get a **coach** that gives graded hints instead of answers; half get a plain **answer-bot**, like the chatbot one tab away. The dashboard compares the two.

Built by **The Lazy Genius** for the 100xEngineers C7 capstone (*Learning OS: Assisted Independence*). Runs entirely on your own machine.

![Practice with the coach](docs/screenshots/sql-coach.png)

## Highlights

- **Any topic.** Each topic is a folder of JSON in `content/packs/`. Question types: **SQL** (graded by running the query on a real dataset), **multiple choice**, and **short answer** (text or numbers with a tolerance). Ships with *SQL basics* (36 questions) and *Video editing basics*.
- **A coach with a policy.** Rules decide when to help and how much: no hint until you've tried, then nudge → concept → skeleton → full answer. Learners who've been solving alone have to try harder before each rung unlocks. The full answer costs XP and must be typed, not pasted.
- **A guard on the model.** Hints are worded by a local model (Ollama), but every model hint is checked. SQL hints are executed against the dataset; other answers are matched as text. If a hint would give the answer away, the written hint replaces it.
- **A real removal test.** Same solo questions for everyone: form A right after practice, form B days later. Graded by rules, not by a model.
- **Built for learners.** Name-only sign-in, adaptive practice that never repeats, skill bars, XP, streaks, mood check-ins, a your-rows-vs-expected-rows diff and a clickable table explorer.
- **Local and private.** SQLite by default; optional Supabase (Postgres) for SQL topics. Nothing leaves your machine unless you connect it.

| | |
|---|---|
| ![Learner home with topics](docs/screenshots/home.png) | ![Multiple-choice topic](docs/screenshots/video-choice.png) |
| ![The answer-bot (comparison group)](docs/screenshots/answer-bot.png) | ![Lab results dashboard](docs/screenshots/dashboard.png) |

*Screenshots use made-up demo learners and simulated scores.*

## Quick start (Windows)

1. Install [Node.js 20 or 22](https://nodejs.org) and [Ollama](https://ollama.com), then run `ollama pull llama3.1`.
2. Clone this repo and double-click **`Start Learning OS.bat`**. The first run installs dependencies.
3. Open http://localhost:3000/login, type a name, press **Start**.

macOS / Linux: `npm install && npm run dev`.

No Ollama? It still works: the coach falls back to the written hints and the answer-bot shows the reference answer.

## Running a study

1. **Learners** page: add people, or let them type their name at `/login`. Each new learner is randomly assigned to the coach or the answer-bot group, keeping the groups balanced.
2. Each learner does a **first session**: practice, a check-in, the solo round (form A), another check-in.
3. After *N* days (Settings, default 2) the **retest** unlocks: form B, assistant off.
4. **Lab results** shows coach vs answer-bot on the immediate test and the delayed retest, with every learner as a dot and a permutation-test p-value. Export CSVs for your write-up.

Set retest days to 0 to try the whole flow in one sitting.

## Add your own topic

See **[CONTENT.md](CONTENT.md)**. In short: create `content/packs/<your-topic>/pack.json` with skills and questions. Problems in a pack show up on the Questions page.

## How it works

| Part | Decided by |
|---|---|
| When a hint unlocks and how much it reveals | **Rules** (attempts, time, the learner's record) |
| Wording a hint for the learner's attempt | **Model** (local Ollama) |
| Whether a hint leaks the answer | **Rules** (run / match the answer) |
| Right or wrong | **Rules** (result set, option index, accepted answers) |
| Publishing results | **Human**, you |

Stack: Next.js 15, React 19, Tailwind 4, SQLite (better-sqlite3), optional Postgres (Supabase), CodeMirror, Ollama.

## Research it builds on

- Bastani et al., *Generative AI without guardrails can harm learning*, PNAS 2025. doi:10.1073/pnas.2422633122
- Kestin et al., *AI tutoring outperforms in-class active learning*, Scientific Reports 2025. doi:10.1038/s41598-025-97652-6
- Wu et al., Scientific Reports 2025. doi:10.1038/s41598-025-98385-2
- Lee et al., *The Impact of Generative AI on Critical Thinking*, CHI 2025. doi:10.1145/3706598.3713778

## Security & privacy

Learner data, local databases and any saved Supabase connection string live in `data/`, which is git-ignored and never leaves your machine. Learner SQL is read-only. The facilitator pages have no password, so run it on a trusted computer. Details in **[SECURITY.md](SECURITY.md)**.

## License & brand

Code: **[Apache License 2.0](LICENSE)**. You're welcome to use it, teach with it and add topics.

The names **"Learning OS"** and **"The Lazy Genius"**, the logo and the visual identity are **not** licensed. Keep the [NOTICE](NOTICE) attribution in any copy or fork, and don't rebrand a copy as the official one. See **[TRADEMARKS.md](TRADEMARKS.md)**.
