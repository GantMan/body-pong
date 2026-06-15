/**
 * DOM UI layer: retro menu, camera dropdown, mirror toggle, and transient
 * banners (positioning hints, countdown, score, game over).
 *
 * Kept separate from the canvas renderer: this owns HTML controls that need
 * real pointer events, while gameplay visuals are drawn on the canvas. The
 * controller exposes small imperative methods the orchestrator (main.ts) calls
 * as the state machine advances.
 */
import type { CameraDeviceInfo } from "../camera/camera";
import type { Mode, Side } from "../config";

export interface UiCallbacks {
  onSelectMode: (mode: Mode, side?: Side) => void;
  onDeviceChange: (deviceId: string) => void;
  onToggleMirror: () => void;
  onRestart: () => void;
}

export class UI {
  private banner: HTMLDivElement;
  private panel: HTMLDivElement | null = null;
  private select: HTMLSelectElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly cb: UiCallbacks,
  ) {
    this.banner = document.createElement("div");
    this.banner.className = "banner hidden";
    this.root.appendChild(this.banner);
  }

  /** Top control bar: camera picker + mirror toggle. */
  buildControls(
    devices: CameraDeviceInfo[],
    activeId: string | null,
    mirrored: boolean,
  ): void {
    const existing = this.root.querySelector(".controls");
    if (existing) existing.remove();

    const bar = document.createElement("div");
    bar.className = "controls";

    const label = document.createElement("label");
    label.textContent = "CAM";
    label.style.color = "var(--neon-cyan)";

    const select = document.createElement("select");
    for (const d of devices) {
      const opt = document.createElement("option");
      opt.value = d.deviceId;
      opt.textContent = d.label;
      if (d.deviceId === activeId) opt.selected = true;
      select.appendChild(opt);
    }
    select.addEventListener("change", () =>
      this.cb.onDeviceChange(select.value),
    );
    this.select = select;

    const toggle = document.createElement("label");
    toggle.className = "toggle";
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.checked = mirrored;
    cb.addEventListener("change", () => this.cb.onToggleMirror());
    toggle.append(cb, document.createTextNode("MIRROR"));

    bar.append(label, select, toggle);
    this.root.appendChild(bar);
  }

  /** Update the dropdown after (re)enumerating devices. */
  refreshDevices(devices: CameraDeviceInfo[], activeId: string | null): void {
    if (!this.select) return;
    this.select.innerHTML = "";
    for (const d of devices) {
      const opt = document.createElement("option");
      opt.value = d.deviceId;
      opt.textContent = d.label;
      if (d.deviceId === activeId) opt.selected = true;
      this.select.appendChild(opt);
    }
  }

  /** Main menu: title + mode buttons. */
  showMenu(): void {
    this.clearPanel();
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
      <h1 class="title">BODY<br/>PONG</h1>
      <p class="subtitle">USE YOUR BODY AS THE PADDLE</p>
      <div class="menu-buttons"></div>
    `;
    const buttons = panel.querySelector(".menu-buttons")!;

    const onePlayer = document.createElement("button");
    onePlayer.className = "btn";
    onePlayer.textContent = "1 PLAYER vs AI";
    onePlayer.addEventListener("click", () =>
      this.cb.onSelectMode("one-player", "left"),
    );

    const twoPlayer = document.createElement("button");
    twoPlayer.className = "btn btn-pink";
    twoPlayer.textContent = "2 PLAYERS";
    twoPlayer.addEventListener("click", () =>
      this.cb.onSelectMode("two-player"),
    );

    buttons.append(onePlayer, twoPlayer);
    this.panel = panel;
    this.root.appendChild(panel);
  }

  /** Game-over screen with the winner and a rematch button. */
  showGameOver(winnerLabel: string): void {
    this.clearPanel();
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
      <h1 class="title">${winnerLabel}<br/>WINS!</h1>
      <div class="menu-buttons"></div>
    `;
    const again = document.createElement("button");
    again.className = "btn";
    again.textContent = "PLAY AGAIN";
    again.addEventListener("click", () => this.cb.onRestart());
    panel.querySelector(".menu-buttons")!.appendChild(again);
    this.panel = panel;
    this.root.appendChild(panel);
  }

  clearPanel(): void {
    if (this.panel) {
      this.panel.remove();
      this.panel = null;
    }
  }

  /** Show a transient banner (positioning hint, countdown, score flash). */
  showBanner(html: string): void {
    this.banner.innerHTML = html;
    this.banner.classList.remove("hidden");
  }

  hideBanner(): void {
    this.banner.classList.add("hidden");
  }
}
