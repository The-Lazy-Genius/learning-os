/**
 * BRAND — fixed. Not configurable from topic packs, settings or env.
 *
 * "Learning OS" and "The Lazy Genius" are the project's names and marks. The code is
 * Apache-2.0 licensed, but that license grants NO rights to these names, logos or
 * visual identity (see TRADEMARKS.md and NOTICE). Forks that change the code must
 * keep the NOTICE attribution and must not present their version as the official one.
 *
 * To teach new topics, add a folder to content/packs — no need to touch this file.
 */
export const BRAND = Object.freeze({
  product: "Learning OS",
  owner: "The Lazy Genius",
  wordmark: ["Learning", "OS"] as const,
  tagline: "Help withheld at the edge of ability, so the skill stays when the help leaves.",
  repo: "https://github.com/The-Lazy-Genius/learning-os",
});
