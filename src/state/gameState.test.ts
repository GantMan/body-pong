import { describe, it, expect } from "vitest";
import { GameState } from "./gameState";

describe("GameState transitions", () => {
  it("starts in MENU", () => {
    expect(new GameState().phase).toBe("MENU");
  });

  it("runs the happy path to PLAYING", () => {
    const g = new GameState();
    g.selectMode("two-player");
    expect(g.phase).toBe("POSITIONING");
    g.beginCountdown();
    expect(g.phase).toBe("COUNTDOWN");
    g.startPlay();
    expect(g.phase).toBe("PLAYING");
  });

  it("selectMode resets scores and records side for one-player", () => {
    const g = new GameState();
    g.scoreLeft = 3;
    g.selectMode("one-player", "right");
    expect(g.mode).toBe("one-player");
    expect(g.playerSide).toBe("right");
    expect(g.scoreLeft).toBe(0);
  });

  it("ignores out-of-order transitions", () => {
    const g = new GameState();
    g.startPlay(); // not in COUNTDOWN
    expect(g.phase).toBe("MENU");
    g.scorePoint("left"); // not PLAYING
    expect(g.scoreLeft).toBe(0);
  });

  it("scores a point and sets serve toward the conceding side", () => {
    const g = new GameState();
    g.selectMode("two-player");
    g.beginCountdown();
    g.startPlay();
    g.scorePoint("left"); // right conceded
    expect(g.scoreLeft).toBe(1);
    expect(g.phase).toBe("SCORED");
    expect(g.serveDirection).toBe(1); // toward right
  });

  it("returns to COUNTDOWN after a non-winning score", () => {
    const g = new GameState(3);
    g.selectMode("two-player");
    g.beginCountdown();
    g.startPlay();
    g.scorePoint("left");
    g.resolveAfterScore();
    expect(g.phase).toBe("COUNTDOWN");
    expect(g.winner).toBeNull();
  });

  it("ends the game when a player reaches the target", () => {
    const g = new GameState(2);
    g.selectMode("two-player");
    const play = () => {
      g.beginCountdown();
      g.startPlay();
    };
    play();
    g.scorePoint("right");
    g.resolveAfterScore(); // 1 -> countdown
    play();
    g.scorePoint("right");
    expect(g.winner).toBe("right");
    g.resolveAfterScore();
    expect(g.phase).toBe("GAMEOVER");
    expect(g.isOver).toBe(true);
  });

  it("reset returns to the menu and clears scores", () => {
    const g = new GameState();
    g.selectMode("two-player");
    g.beginCountdown();
    g.startPlay();
    g.scorePoint("left");
    g.reset();
    expect(g.phase).toBe("MENU");
    expect(g.scoreLeft).toBe(0);
    expect(g.winner).toBeNull();
  });
});
