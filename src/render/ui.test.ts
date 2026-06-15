import { describe, it, expect, vi, beforeEach } from "vitest";
import { UI, type UiCallbacks } from "./ui";

function setup() {
  const root = document.createElement("div");
  document.body.appendChild(root);
  const cb: UiCallbacks = {
    onSelectMode: vi.fn(),
    onDeviceChange: vi.fn(),
    onToggleMirror: vi.fn(),
    onRestart: vi.fn(),
  };
  const ui = new UI(root, cb);
  return { root, cb, ui };
}

beforeEach(() => {
  document.body.innerHTML = "";
});

describe("UI menu", () => {
  it("renders mode buttons that fire callbacks", () => {
    const { root, cb, ui } = setup();
    ui.showMenu();
    const buttons = root.querySelectorAll<HTMLButtonElement>(".btn");
    expect(buttons).toHaveLength(2);

    buttons[0].click(); // 1 player
    expect(cb.onSelectMode).toHaveBeenCalledWith("one-player", "left");
    buttons[1].click(); // 2 player
    expect(cb.onSelectMode).toHaveBeenCalledWith("two-player");
  });

  it("clears the panel", () => {
    const { root, ui } = setup();
    ui.showMenu();
    expect(root.querySelector(".panel")).toBeTruthy();
    ui.clearPanel();
    expect(root.querySelector(".panel")).toBeNull();
  });
});

describe("UI controls", () => {
  it("builds a camera dropdown and mirror toggle", () => {
    const { root, cb, ui } = setup();
    ui.buildControls(
      [
        { deviceId: "a", label: "Cam A" },
        { deviceId: "b", label: "Cam B" },
      ],
      "b",
      true,
    );
    const select = root.querySelector<HTMLSelectElement>("select")!;
    expect(select.options).toHaveLength(2);
    expect(select.value).toBe("b"); // active selected

    select.value = "a";
    select.dispatchEvent(new Event("change"));
    expect(cb.onDeviceChange).toHaveBeenCalledWith("a");

    const checkbox = root.querySelector<HTMLInputElement>(
      ".toggle input",
    )!;
    expect(checkbox.checked).toBe(true);
    checkbox.dispatchEvent(new Event("change"));
    expect(cb.onToggleMirror).toHaveBeenCalled();
  });

  it("replaces controls on rebuild instead of duplicating", () => {
    const { root, ui } = setup();
    ui.buildControls([{ deviceId: "a", label: "A" }], "a", false);
    ui.buildControls([{ deviceId: "b", label: "B" }], "b", false);
    expect(root.querySelectorAll(".controls")).toHaveLength(1);
  });
});

describe("UI banner + game over", () => {
  it("shows and hides the banner", () => {
    const { root, ui } = setup();
    ui.showBanner("GO");
    const banner = root.querySelector(".banner")!;
    expect(banner.classList.contains("hidden")).toBe(false);
    expect(banner.innerHTML).toBe("GO");
    ui.hideBanner();
    expect(banner.classList.contains("hidden")).toBe(true);
  });

  it("game-over rematch button fires onRestart", () => {
    const { root, cb, ui } = setup();
    ui.showGameOver("LEFT");
    root.querySelector<HTMLButtonElement>(".btn")!.click();
    expect(cb.onRestart).toHaveBeenCalled();
  });
});
