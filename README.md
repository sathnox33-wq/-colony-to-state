# Colony to State

A study game for 8th grade North Carolina Social Studies ("From Colony to State"), being rebuilt
as a top-down colonial RPG that you play with friends. Studying drives everything: the same 100
questions from the study guide power Test Preparation, the RPG world and every minigame.

This is **Stage 2: Foundations**. It contains the systems the game is built on, with labs to
test them. Port Liberty (the walkable town) arrives in Stage 3.

## Run it

    npm install
    npm run dev        # local dev server
    npm test           # unit tests (content, saves, assets, rig, networking)
    npm run build      # typecheck + production build in dist/

## Layout

| Folder | What it holds |
|---|---|
| `src/content` | The 100 canonical questions (`data/qdata.txt`, verbatim), parser, fingerprint lock, answer shuffling for play |
| `src/save` | Save format v2: an append-only log of validated operations, deterministic merge, backups, migration from the original app (`colony2state.v1`) |
| `src/assets` | Asset manifest (every image slot by id), validation, placeholder generator, browser asset store with drop-in previews |
| `src/rig` | Cut-out character rig (parts, pivots, joints, attachment points, equipment slots), solver, 25 procedural animations, Pixi renderer |
| `src/net` | Multiplayer protocol, authoritative hub (lobby codes, movement checks, preset chat, shared world claims), transports (local simulator, browser tabs, online stub), interpolation, bots |
| `src/ui` | Sunpine design tokens and components |
| `src/views` | Home, Test Prep preview, Rig Lab, Asset Lab, Multiplayer Lab, Saves, Design |
| `public/assets` | Where finished art goes (see its README) |
| `tests` | Vitest suites |

## Rules that must not break

- The 100 questions and answer key are the source of truth and are never edited. A test fails if
  a single character changes (`tests/content.test.ts`). Answer positions are shuffled only in play.
- Saves are never resolved by "most progress wins". Operations from every device are merged by id
  and replayed through the same rules (`src/save/reduce.ts`), which the server will also run.
- Code never refers to an image file directly. Everything goes through the manifest, so any asset
  can be replaced, and missing art falls back to a placeholder.
- No free-text chat and no typed names: preset phrases, emotes and generated names only.
