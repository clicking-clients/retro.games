# Retro Games

Nine retro games that run in the browser on desktop and mobile. Plain HTML, CSS and JavaScript: no build step and no dependencies.

**Play:** https://clicking-clients.github.io/retro.games/

| Game | Type | Controls |
|---|---|---|
| Chompy | Maze arcade, with 3 mazes and an optional time limit | Arrows / WASD · swipe or D-pad |
| Block Stack | Falling-block puzzle | Arrows, Space to drop · swipe, tap to rotate |
| Wormy | Snake | Arrows / WASD · swipe or D-pad |
| Bubble Pop | Bubble breakout | Mouse / arrows, Space · drag to move, tap to launch |
| Road Dash | Road and river crossing | Arrows / WASD · swipe or D-pad |
| Paddle Ball | Table tennis vs CPU or 2 players on one screen | ←/→ and A/D · drag in your half |
| Number Defenders | Maths: type answers to falling sums | Number keys · on-screen keypad |
| Word Defenders | Spelling: type falling words, custom word lists | Keyboard · on-screen keyboard |
| Pipe Dream | Maths puzzle: lay a pipe that adds up to the target | Click or drag |

## Structure

```
index.html              homepage (game grid, filters, best scores)
assets/
  portal.css            the shared theme for every page
  portal.js             shared game shell: top bar, HUD, canvas scaling, start/pause/game-over
                        screens, keyboard + touch + swipe input, sound, best scores
  defenders.js          shared engine for Number Defenders and Word Defenders
  press-start-2p.woff2  pixel font (self-hosted, OFL licence)
games/<name>/
  index.html            tiny shell that loads game.js
  game.js               the game itself
```

## Adding a game

1. Copy `games/wormy/` to `games/<new-name>/`. Change the `<title>` in `index.html`.
2. In `game.js`, call `mountGame({...})` from `assets/portal.js` with your canvas size and these hooks:
   - `start(settings)` runs when the player presses Play
   - `update(dt)` runs 60 times a second while playing
   - `draw(ctx)` runs every frame
   - `onDir`, `onButton`, `onKey` and `onPointer` receive input
3. Call `g.end({ score })` when the game is over. The portal saves the best score and shows the game-over screen.
4. Add a card for the game to `index.html`.

## Running locally

Any static server works, for example `python3 -m http.server`, then open http://localhost:8000. Opening the file directly with `file://` won't load the ES modules.
