# Snake Garden

Follow Fig through 18 gardens in six regions. Choose **APPs → Games → Arcade games → Snake Garden** and start with **Play trail**. **Gardens** lets you jump to any level and change pace.

## On the trail

Swipe on the garden, tap the direction pad, or use the arrow keys or WASD. Steering starts play. The center button starts, pauses or moves one cell in Step mode. Space pauses during a run. Escape or P opens the game menu. Two turns can be buffered. You can cross the very last cell of your tail as it moves away.

Eat the required fruit and pass through the glowing arch. Each garden awards a star for finishing, a star for finding both gold stars and a star for meeting the step target. The album records the best result for each garden and unlocks eight snake colors. The score tracker rewards chains of fruit within 18 moves. A blue hourglass slows the pace and doubles fruit points for 24 moves.

- Gold keys unlock red gates. Violet tunnels connect distant squares. Turquoise borders wrap around.
- Arrows turn Fig for the next square unless that would reverse her into her neck.
- U, Ctrl+Z or **Rewind** takes back up to eight inputs. Each trail attempt has two rewinds, including after a collision.
- **More modes** offers Classic, Open borders and a daily harvest. The daily course and starting seed change at midnight UTC. You get 150 moves at Classic speed.
- **Options** includes four paces from Step to Dash, sound levels, reduced motion, contrast, a steering hint and a frame meter.

## Saving a game

Automatic recovery remembers the latest attempt. Returning from pause, opening a file or continuing a game waits for a direction or the center button before moving. The file includes the body, pickups, seed state, queued turns, time within a move, rewind history and album. Opening another album keeps the better local records.

Use **Game files** to save or open a separate `.game.json` copy. Guests can download a copy in Files before closing the tab. Signed-in players use their own My files workspace. Named files track revisions and warn if another window changes a file. This release uses the `snake-garden/1` format.

## Development

Run from this checkout with Node 24.

```sh
npm ci
npm run typecheck
npm test
npm run build
```

Run `node build.mjs --demo` and serve `dist/` over HTTP for a standalone preview with quick resume. Named Files require the WebOS desktop. The release entry is `index.mjs`. The Canvas 2D view caches the terrain separately from Fig and the animated pickups. Art, type and the three music tracks are bundled locally. See [asset credits](ASSETS.md).

`tests/trail.test.mjs` contains a full three-star route for each garden with a checkpoint round trip after every move. It also exercises controls, collision, timing, daily seeds, imports, rewinds and record merging. `tests/checkpoint.test.mjs` exercises guest and account ownership. The earlier preview model, its tests and the [original design notes](design/README.md) remain for reference. The release requires no Phaser or Rive runtime.

Browser verification uses Chromium with synthetic keyboard, pointer and phone touch input. Account storage beyond the test fixtures and physical devices need separate testing.
