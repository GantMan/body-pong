/**
 * Game state machine.
 *
 * Phases: MENU -> POSITIONING -> COUNTDOWN -> PLAYING -> SCORED -> (COUNTDOWN |
 * GAMEOVER) -> ... -> MENU. This class owns phase, mode, side choice, and the
 * score; the per-frame ball physics live in the orchestrator. Transitions are
 * explicit methods so they can be unit-tested independently of rendering.
 */
import { CONFIG, type Mode, type Phase, type Side } from "../config";

export class GameState {
  phase: Phase = "MENU";
  mode: Mode = "two-player";
  /** Human side in one-player mode (AI takes the other). */
  playerSide: Side = "left";
  scoreLeft = 0;
  scoreRight = 0;
  winner: Side | null = null;
  /** Who serves next; alternates / favors the player who was scored on. */
  serveDirection: 1 | -1 = 1;

  private readonly pointsToWin: number;

  constructor(pointsToWin: number = CONFIG.rules.pointsToWin) {
    this.pointsToWin = pointsToWin;
  }

  /** Choose a mode from the menu and advance to positioning. */
  selectMode(mode: Mode, playerSide: Side = "left"): void {
    this.mode = mode;
    this.playerSide = playerSide;
    this.scoreLeft = 0;
    this.scoreRight = 0;
    this.winner = null;
    this.phase = "POSITIONING";
  }

  /** Start gesture satisfied -> run the 3..2..1 countdown. */
  beginCountdown(): void {
    if (this.phase !== "POSITIONING" && this.phase !== "SCORED") return;
    this.phase = "COUNTDOWN";
  }

  /** Countdown finished -> ball is live. */
  startPlay(): void {
    if (this.phase !== "COUNTDOWN") return;
    this.phase = "PLAYING";
  }

  /**
   * Register a point for `side`. Advances to SCORED (the orchestrator runs the
   * score effect), records a winner if the target is reached, and sets the next
   * serve toward the player who conceded so they get the ball.
   */
  scorePoint(side: Side): void {
    if (this.phase !== "PLAYING") return;
    if (side === "left") {
      this.scoreLeft += 1;
      // Left scored, so right was scored on: serve toward right next.
      this.serveDirection = 1;
    } else {
      this.scoreRight += 1;
      this.serveDirection = -1;
    }
    if (this.scoreLeft >= this.pointsToWin) this.winner = "left";
    else if (this.scoreRight >= this.pointsToWin) this.winner = "right";
    this.phase = "SCORED";
  }

  /** After the score effect: end the game or set up the next serve. */
  resolveAfterScore(): void {
    if (this.phase !== "SCORED") return;
    this.phase = this.winner ? "GAMEOVER" : "COUNTDOWN";
  }

  /** Back to the menu (e.g. after game over or quitting). */
  reset(): void {
    this.phase = "MENU";
    this.scoreLeft = 0;
    this.scoreRight = 0;
    this.winner = null;
  }

  get isOver(): boolean {
    return this.phase === "GAMEOVER";
  }
}
