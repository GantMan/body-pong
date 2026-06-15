/**
 * Orchestrator. Wires camera + pose detection + physics + AI + effects +
 * renderer through the game state machine, driven by a single rAF loop.
 *
 * Performance strategy (keep gameplay >=24 FPS):
 *  - The render loop runs every frame and reuses the most recent cached poses.
 *  - Pose detection runs async and never blocks a frame; overlapping runs are
 *    suppressed with a busy flag.
 *  - Segmentation is throttled (SegmentationRunner) and the dim auto-disables
 *    when FPS dips (DimController).
 */
import { Camera } from "./camera/camera";
import { CONFIG, type Mode, type Pose, type Side } from "./config";
import { GameLoop } from "./loop";
import { armsRaised, HoldTimer } from "./pose/gesture";
import {
  assignOnePlayer,
  assignTwoPlayers,
  countBySide,
} from "./pose/poseAssign";
import {
  PoseDetector,
  createMoveNetEstimator,
} from "./pose/poseDetector";
import {
  buildPlayerSegments,
  resolveCollision,
  type MovingSegment,
} from "./game/collision";
import { rampSpeed, stepBall, type Ball } from "./game/ball";
import { checkScore, serve } from "./game/rules";
import { AiPaddle, defaultAiConfig } from "./game/ai";
import { GameState } from "./state/gameState";
import { Renderer, type Scene } from "./render/renderer";
import { DimController, ParticleSystem, ScreenFlash } from "./render/effects";
import { UI } from "./render/ui";
import {
  SegmentationRunner,
  createSelfieSegmenter,
} from "./segmentation/segmenter";
import "./styles.css";

const SCORE_PAUSE_SECONDS = 1.6;
const COUNTDOWN_SECONDS = 3;

class Game {
  private readonly video = document.querySelector<HTMLVideoElement>("#video")!;
  private readonly canvas = document.querySelector<HTMLCanvasElement>("#game")!;
  private readonly uiRoot = document.querySelector<HTMLElement>("#ui-root")!;

  private readonly camera = new Camera();
  private readonly renderer = new Renderer(this.canvas);
  private readonly state = new GameState();
  private readonly particles = new ParticleSystem();
  private readonly flash = new ScreenFlash();
  private readonly dim = new DimController();
  private readonly startHold = new HoldTimer(CONFIG.gesture.holdSeconds);
  private readonly loop: GameLoop;
  private readonly ui: UI;

  private detector: PoseDetector | null = null;
  private detecting = false;
  private segRunner: SegmentationRunner | null = null;

  // Cached detection results reused every frame.
  private leftPose: Pose | null = null;
  private rightPose: Pose | null = null;
  private prevLeftPose: Pose | null = null;
  private prevRightPose: Pose | null = null;

  private ball: Ball | null = null;
  private ai: AiPaddle | null = null;
  private countdown = 0;
  private scorePause = 0;

  constructor() {
    this.ui = new UI(this.uiRoot, {
      onSelectMode: (mode, side) => this.startMatch(mode, side),
      onDeviceChange: (id) => void this.switchCamera(id),
      onToggleMirror: () => this.camera.toggleMirror(),
      onRestart: () => this.toMenu(),
    });
    this.loop = new GameLoop((dt) => this.onFrame(dt));
    window.addEventListener("resize", () => this.renderer.resize());
  }

  async init(): Promise<void> {
    try {
      await this.camera.start();
      await this.camera.attachTo(this.video);
      const devices = await this.camera.listDevices();
      this.ui.buildControls(
        devices,
        this.camera.activeDeviceId ?? devices[0]?.deviceId ?? null,
        this.camera.isMirrored,
      );
    } catch (err) {
      this.ui.showBanner(
        `CAMERA BLOCKED<br/><span style="font-size:12px">grant webcam access and reload</span>`,
      );
      console.error("Camera init failed", err);
      return;
    }

    this.renderer.resize();
    // Start rendering the camera immediately so the user sees something while
    // the (heavy) pose model loads + warms up.
    this.loop.start();
    this.ui.showBanner(
      `LOADING…<br/><span style="font-size:12px">warming up pose AI</span>`,
    );

    // The pose model is required, so gate the menu on it being loaded AND warm.
    // The first inference of a TF.js model compiles WebGL shaders synchronously
    // on the main thread; paying that here (behind the loading screen) is what
    // stops the freeze when the player first enters POSITIONING.
    const ready = await this.loadPoseModel();
    if (!ready) return; // failure banner is already shown

    this.ui.hideBanner();
    this.ui.showMenu();

    // Segmentation only powers the optional background dim, so load + warm it in
    // the background. `segRunner` stays null until it's warm, and renderScene
    // guards on it, so the dim simply uses the uniform fallback until then —
    // never freezing, and switching to segmented dim seamlessly once ready.
    void this.loadSegmentation();
  }

  private async loadPoseModel(): Promise<boolean> {
    try {
      const estimator = await createMoveNetEstimator();
      this.detector = new PoseDetector(estimator);
      await this.warmUp((input, w, h) =>
        this.detector!.detect(input, w, h, false),
      );
      return true;
    } catch (err) {
      console.error("Pose model failed to load", err);
      this.ui.showBanner("POSE MODEL FAILED TO LOAD");
      return false;
    }
  }

  private async loadSegmentation(): Promise<void> {
    try {
      const segmenter = await createSelfieSegmenter();
      await this.warmUp((input) => segmenter.maskFor(input));
      this.segRunner = new SegmentationRunner(segmenter);
    } catch (err) {
      // Segmentation is optional; uniform dim still works.
      console.warn("Segmentation unavailable; using uniform dim", err);
    }
  }

  /**
   * Run one inference to force shader compilation up front. Prefers the live
   * video (matches runtime input) and falls back to a blank canvas.
   */
  private async warmUp(
    run: (
      input: HTMLVideoElement | HTMLCanvasElement,
      w: number,
      h: number,
    ) => Promise<unknown>,
  ): Promise<void> {
    let input: HTMLVideoElement | HTMLCanvasElement;
    let w: number;
    let h: number;
    if (this.videoReady) {
      input = this.video;
      w = this.video.videoWidth;
      h = this.video.videoHeight;
    } else {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      input = canvas;
      w = 256;
      h = 256;
    }
    try {
      await run(input, w, h);
    } catch (err) {
      console.warn("Model warm-up inference failed (non-fatal)", err);
    }
  }

  private async switchCamera(deviceId: string): Promise<void> {
    await this.camera.start(deviceId);
    await this.camera.attachTo(this.video);
  }

  private startMatch(mode: Mode, side: Side = "left"): void {
    this.state.selectMode(mode, side);
    this.startHold.reset();
    this.ai =
      mode === "one-player"
        ? new AiPaddle(defaultAiConfig(side === "left" ? "right" : "left"))
        : null;
    this.ui.clearPanel();
  }

  private toMenu(): void {
    this.state.reset();
    this.ball = null;
    this.ai = null;
    this.particles.clear();
    this.ui.hideBanner();
    this.ui.showMenu();
  }

  /** Whether the video has decoded frames we can run detection on. */
  private get videoReady(): boolean {
    return this.video.readyState >= 2 && this.video.videoWidth > 0;
  }

  private triggerDetection(): void {
    if (!this.detector || this.detecting || !this.videoReady) return;
    this.detecting = true;
    const vw = this.video.videoWidth;
    const vh = this.video.videoHeight;
    const mirrored = this.camera.isMirrored;
    void this.detector
      .detect(this.video, vw, vh, mirrored)
      .then((poses) => this.updateAssignment(poses))
      .catch((err) => console.error("detect failed", err))
      .finally(() => {
        this.detecting = false;
      });
  }

  private updateAssignment(poses: Pose[]): void {
    this.prevLeftPose = this.leftPose;
    this.prevRightPose = this.rightPose;
    const assignment =
      this.state.mode === "one-player"
        ? assignOnePlayer(poses, this.state.playerSide)
        : assignTwoPlayers(poses);
    this.leftPose = assignment.left;
    this.rightPose = assignment.right;
  }

  private onFrame(dt: number): void {
    const fps = this.loop.fpsMeter.fps;

    // Detection runs during phases that need bodies.
    if (
      this.state.phase === "POSITIONING" ||
      this.state.phase === "COUNTDOWN" ||
      this.state.phase === "PLAYING"
    ) {
      this.triggerDetection();
    }

    switch (this.state.phase) {
      case "POSITIONING":
        this.updatePositioning(dt);
        break;
      case "COUNTDOWN":
        this.updateCountdown(dt);
        break;
      case "PLAYING":
        this.updatePlaying(dt);
        break;
      case "SCORED":
        this.updateScored(dt);
        break;
    }

    // Effects.
    this.particles.update(dt);
    this.flash.update(dt);
    this.dim.enabled =
      this.state.phase === "PLAYING" || this.state.phase === "COUNTDOWN";
    this.dim.update(dt, fps);

    this.renderScene();
  }

  private updatePositioning(dt: number): void {
    const player1Up = armsRaised(this.leftPose);
    const player2Up = armsRaised(this.rightPose);

    let held: boolean;
    let hint: string;

    if (this.state.mode === "two-player") {
      const sides = countBySide([
        ...(this.leftPose ? [this.leftPose] : []),
        ...(this.rightPose ? [this.rightPose] : []),
      ]);
      if (!this.leftPose || !this.rightPose) {
        hint =
          sides.left + sides.right < 2
            ? "STEP INTO VIEW<br/><span style='font-size:12px'>one player each side</span>"
            : "SPREAD TO OPPOSITE SIDES";
        held = false;
      } else {
        hint = "BOTH RAISE ARMS TO START";
        held = player1Up && player2Up;
      }
    } else {
      const playerPose =
        this.state.playerSide === "left" ? this.leftPose : this.rightPose;
      if (!playerPose) {
        hint = `STAND ON THE ${this.state.playerSide.toUpperCase()} SIDE`;
        held = false;
      } else {
        hint = "RAISE ARMS TO START";
        held = this.state.playerSide === "left" ? player1Up : player2Up;
      }
    }

    if (this.startHold.update(held, dt)) {
      this.beginCountdown();
      return;
    }

    if (held) {
      this.ui.showBanner(
        `HOLD… ${this.startHold.secondsRemaining}`,
      );
    } else {
      this.ui.showBanner(hint);
    }
  }

  private beginCountdown(): void {
    this.state.beginCountdown();
    this.countdown = COUNTDOWN_SECONDS;
    this.startHold.reset();
  }

  private updateCountdown(dt: number): void {
    this.countdown -= dt;
    if (this.countdown <= 0) {
      this.ball = serve(this.state.serveDirection);
      this.ai?.reset();
      this.state.startPlay();
      this.ui.hideBanner();
      return;
    }
    this.ui.showBanner(String(Math.ceil(this.countdown)));
  }

  private updatePlaying(dt: number): void {
    const ball = this.ball;
    if (!ball) return;

    stepBall(ball, dt);

    // Collide with whichever side the ball is heading toward.
    const headingLeft = ball.vel.x < 0;
    const segments = this.collisionSegmentsFor(headingLeft ? "left" : "right", dt);
    const result = resolveCollision(ball, segments);
    if (result.hit) {
      rampSpeed(ball);
    }

    // Advance the AI paddle (always, so it tracks while the ball approaches).
    if (this.ai) this.ai.update(ball.pos.y, ball.vel.x, dt);

    const scorer = checkScore(ball);
    if (scorer) this.onScore(scorer);
  }

  /** Build the collidable segments for a side (body, or AI paddle). */
  private collisionSegmentsFor(side: Side, dt: number): MovingSegment[] {
    const aiSide = this.ai
      ? this.state.playerSide === "left"
        ? "right"
        : "left"
      : null;
    if (this.ai && side === aiSide) {
      return [this.ai.toSegment()];
    }
    const pose = side === "left" ? this.leftPose : this.rightPose;
    const prev = side === "left" ? this.prevLeftPose : this.prevRightPose;
    return pose ? buildPlayerSegments(pose, prev, dt) : [];
  }

  private onScore(scorer: Side): void {
    this.state.scorePoint(scorer);
    this.scorePause = SCORE_PAUSE_SECONDS;
    this.flash.trigger(0.65);
    const ball = this.ball;
    if (ball) {
      const color =
        scorer === "left"
          ? CONFIG.colors.leftPlayer
          : CONFIG.colors.rightPlayer;
      // Burst near the edge the ball exited.
      const bx = ball.pos.x < 0.5 ? 0.04 : 0.96;
      this.particles.burst(bx, ball.pos.y, color, 70);
      this.particles.burst(bx, ball.pos.y, CONFIG.colors.ball, 30);
    }
    this.ball = null;
  }

  private updateScored(dt: number): void {
    this.scorePause -= dt;
    const sideWord = (s: Side) => (s === "left" ? "LEFT" : "RIGHT");
    this.ui.showBanner(
      `${this.state.scoreLeft} : ${this.state.scoreRight}`,
    );
    if (this.scorePause <= 0) {
      this.state.resolveAfterScore();
      if (this.state.isOver && this.state.winner) {
        this.ui.showGameOver(sideWord(this.state.winner));
      } else {
        this.countdown = COUNTDOWN_SECONDS;
      }
    }
  }

  private renderScene(): void {
    const dimValue = this.dim.value;
    const showCourt =
      this.state.phase === "PLAYING" ||
      this.state.phase === "COUNTDOWN" ||
      this.state.phase === "SCORED";

    // Refresh the segmentation mask (throttled) only when dim is active.
    let mask: HTMLCanvasElement | null = null;
    if (dimValue > 0 && this.segRunner && this.videoReady) {
      mask = this.segRunner.maybeUpdate(this.video);
    }

    const aiSide: Side | null = this.ai
      ? this.state.playerSide === "left"
        ? "right"
        : "left"
      : null;

    const scene: Scene = {
      source: this.videoReady ? this.video : null,
      mirrored: this.camera.isMirrored,
      dim: dimValue,
      mask,
      leftPose: aiSide === "left" ? null : this.leftPose,
      rightPose: aiSide === "right" ? null : this.rightPose,
      ball: this.ball,
      aiPaddle:
        this.ai && aiSide
          ? {
              x: this.ai.toSegment().a.x,
              y: this.ai.y,
              halfHeight: CONFIG.ai.paddleHalfHeight,
              side: aiSide,
            }
          : null,
      scoreLeft: this.state.scoreLeft,
      scoreRight: this.state.scoreRight,
      showCourt,
    };

    this.renderer.render(scene);

    // Particles + flash drawn on top of the canvas scene.
    this.particles.draw(this.renderer.ctx, this.renderer.width, this.renderer.height);
    this.flash.draw(this.renderer.ctx, this.renderer.width, this.renderer.height);
  }
}

const game = new Game();
void game.init();
(window as unknown as { __game?: Game }).__game = game;
