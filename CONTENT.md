# Adding a topic

Every topic in Learning OS is one folder in `content/packs/`. Add a folder, restart the app (or just refresh in dev mode) and it appears for learners. No code changes.

```
content/packs/
  sql-lazy-shop/          ← SQL topic with its own dataset
    pack.json
    dataset.sql
  video-editing-basics/   ← non-SQL topic (multiple choice + short answer)
    pack.json
```

Problems in a pack (a missing field, a broken JSON comma) show up on the **Questions** page, so you can fix them without reading logs.

## pack.json

```jsonc
{
  "id": "photo-basics",                 // lowercase letters, digits, dashes
  "title": "Photography basics",
  "subtitle": "Exposure in 10 minutes", // optional
  "description": "…",                   // optional
  "dataset": "dataset.sql",             // only if the topic has SQL questions

  "skills": [
    {
      "id": "aperture",
      "label": "Aperture",
      "concept": "A smaller f-number means a wider opening and more light.",  // hint rung 2
      "example": "f/2 lets in 4× the light of f/4."                           // optional
    }
  ],

  "questions": [ … ]
}
```

### How questions are used

For **each skill**, write:

| What | Fields | Used for |
|---|---|---|
| 2–4 practice questions | `"phase": "practice"`, `"level": 1 \| 2 \| 3` | Practice. The app picks one per skill at the learner's level and never repeats one if it can avoid it. |
| 1 test question, form A | `"phase": "test"`, `"form": "A"` | Solo round at the end of the first session (assistant off). |
| 1 test question, form B | `"phase": "test"`, `"form": "B"` | Delayed retest, days later (assistant off). |

Keep forms A and B about the same difficulty, so the immediate test and the retest can be compared. Everyone gets the same test questions, so the coach and answer-bot groups can be compared too.

Every question needs `id`, `skill`, `phase`, `type`, `title`, `prompt`. Practice questions should also have a `nudge` (hint rung 1) and a `skeleton` (hint rung 3: a partial answer). `explanation` is shown after a correct answer.

### Question types

**Multiple choice**

```json
{ "id": "aperture-1", "skill": "aperture", "phase": "practice", "level": 1, "type": "choice",
  "title": "More light", "prompt": "Which aperture lets in the most light?",
  "options": ["f/16", "f/8", "f/2.8", "f/1.8"], "answer": 3,
  "nudge": "Smaller number, bigger opening.", "explanation": "f/1.8 is the widest of these." }
```

`answer` is the 0-based index of the correct option.

**Short answer: text**

```json
{ "type": "text", "accept": ["shutter speed", "shutter"], "caseSensitive": false, … }
```

Any string in `accept` is correct. Spaces, capitals and a trailing full stop are ignored.

**Short answer: number**

```json
{ "type": "text", "numeric": { "value": 48, "tolerance": 2 }, … }
```

Correct if the learner's number is within `tolerance` of `value`.

**SQL**

```json
{ "type": "sql", "solution": "SELECT name FROM customers WHERE city = 'Pune';", "ordered": false, … }
```

Graded by result set: the learner's rows are compared with the rows your `solution` returns. Column order and letter case don't matter; row order only matters when `"ordered": true`. SQL topics need a `dataset` file with `CREATE TABLE` and `INSERT` statements. Use portable SQL (it runs on SQLite locally and Postgres on Supabase). Learner queries are always read-only.

## Writing hints that teach

- **Nudge** points where to look. It never names the answer.
- **Concept** explains the idea with an example on *something else* (the SQL topic uses made-up library tables), so it can't leak a test answer.
- **Skeleton** is the answer with blanks.
- The full answer exists as a last resort; it costs XP and is logged.

When Ollama is running, rungs 1–2 are reworded for the learner's actual attempt. A guard checks every model-written hint and swaps in your written hint if it would give the answer away.

## What packs can't change

App name, logo, colours and credits are fixed in the app (`src/lib/brand.ts`) and not configurable from packs. See [TRADEMARKS.md](TRADEMARKS.md).
