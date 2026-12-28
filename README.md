# Pipe Town

A relaxed puzzle game about plumbing a growing town. Bring clean water to every
building and take the sewage away again. It runs in a web browser on a computer,
tablet or phone.

**Play:** https://shrinky0dink.github.io/Game1/ (works once the game has been published)

The older cat game is still here: https://shrinky0dink.github.io/Game1/cat-catches-fish/

## How to play

1. Choose a piece at the bottom, then click or tap a tile to place it.
2. Click the same piece again to rotate it. Choosing a different piece and clicking swaps it.
3. Use the **Water** tab for clean water and the **Sewage** tab for sewage. They are separate pipes and can cross.
4. Press **Turn on water**. Unhappy buildings tell you what is wrong.
5. When everyone is happy, the town grows and your pipes stay in place.

| Piece | Cost | What it does |
| --- | --- | --- |
| Straight, Corner | 5 | Carry flow either way |
| Splitter | 20 | One way in, up to three ways out, shared equally between the outputs you connect |
| Merger | 20 | Up to three ways in, one way out |
| Filter plant | 50 | Cleans dirty water; three quarters of the flow gets through |
| Pump | 40 | Lifts flow up one step; goes on the low tile right before the hill |

- The number on a building is how much water it needs. The number on a spring or river is how much it gives.
- Blue with arrows is clean water, green with dots is dirty water, and brown with stripes is sewage.
- Deleting a piece gives back its full price. Spending less earns more stars.
- Drag to move the map. Pinch, scroll or use the + and − buttons to zoom.
- Keyboard: `1`–`8` choose a tool, `R` or right-click rotates, `Z` undoes, `X` is X-ray.
- Progress is saved in your own browser only.

## Reporting a bug

Open the [Issues page](https://github.com/Shrinky0Dink/Game1/issues), press **New issue**, and say
which stage you were on, what you did, what happened, and what device and browser you used.
A screenshot helps a lot.

## For whoever works on the code

TypeScript, Vite and Phaser 3. There is no server.

| Folder | Contents |
| --- | --- |
| `src/sim` | Flow rules and piece definitions. No graphics. |
| `src/levels` | One JSON data file per stage |
| `src/game` | Editing, undo, budget, saving |
| `src/render` | Drawing the town with Phaser |
| `src/ui` | Buttons, tips and dialogs |
| `tests` | Automated tests, with a worked solution for every stage |
| `public` | Files published as they are, including the cat game |

`npm install`, then `npm run dev` to play locally, `npm test` to test, `npm run build` to build.

**Adding a stage:** copy a file in `src/levels`, edit it, list it in `src/levels/index.ts`, and add a
solution to `tests/solutions.ts`. The tests fail if a stage has no solution within its budget.
Map characters: `0` low ground, `1` high ground, `t`/`T` tree on low/high, `r`/`R` rock on low/high.
Directions: `0` north, `1` east, `2` south, `3` west.

**Adding a piece:** describe it in `src/sim/pieces.ts`, draw it in `src/render/draw.ts`, and give it an
icon in `src/ui/icons.ts`.

Every push to `main` is tested, built and published by `.github/workflows/pages.yml`.
