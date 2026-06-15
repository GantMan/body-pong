# BODY PONG

Webcam-controlled Pong where **your body is the paddle**. Built with TensorFlow.js
(MoveNet MultiPose) for pose detection, a 2D canvas for the retro-neon visuals, and
TypeScript + Vite + Vitest.

The court splits left/right. Each player's skeleton bounces the ball back —
hit it with your arms, shoulders, or torso, and a moving limb adds spin.

## Play

- **2 players** — step into opposite sides of the frame, then **both raise your
  arms for 3 seconds** to start. Defend your edge with your body.
- **1 player vs AI** — pick a side, raise your arms for 3 seconds; a paddle AI
  defends the far side.
- The ball speeds up on every successful hit. First to **7** wins.
- Hit with a moving arm to put **spin** (curve) on the return.

Camera dropdown and a **mirror** toggle live in the top bar. The game is designed
to scale from a desk webcam (testing) to a tripod-mounted wide shot of a room
where two people actually run around.

## Run

```bash
npm install
npm run dev      # http://localhost:5173  (grant webcam access)
```

Other scripts:

```bash
npm test         # Vitest unit suite (118 tests)
npm run build    # type-check + production build
npm run preview  # serve the production build
```

## How it works

Three concerns are decoupled so heavy ML never starves the frame budget (target
**≥24 FPS during play**):

- **Render loop** (`src/loop.ts`) runs every animation frame using the most
  recent cached poses.
- **Pose detection** (`src/pose/`) runs async; overlapping runs are suppressed.
  MoveNet MultiPose Lightning tracks up to 6 people — needed for two players.
- **Segmentation** (`src/segmentation/`) is throttled (every Nth frame, cached
  mask) and the background dim **auto-disables** when FPS dips
  (`DimController` in `src/render/effects.ts`).

### Layout

| Area | Files |
| --- | --- |
| Config + shared types | `src/config.ts` |
| Frame loop + FPS meter | `src/loop.ts` |
| Camera (devices, mirror) | `src/camera/` |
| Pose detect / assign / gesture | `src/pose/` |
| Ball, collision, spin, AI, rules | `src/game/` |
| State machine | `src/state/` |
| Canvas renderer + effects + UI | `src/render/` |
| Background segmentation | `src/segmentation/` |
| Orchestrator | `src/main.ts` |

Game logic works in a resolution-independent **0..1 court space**; the renderer
scales to the canvas. Almost everything except the canvas/GPU glue is a pure
function with colocated `*.test.ts` tests.

## Tuning

Gameplay constants — ball speed/ramp/spin, collision padding, gesture hold time,
AI difficulty, points-to-win, segmentation cadence, colors — all live in
`src/config.ts`.
```
