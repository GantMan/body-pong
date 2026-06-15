/**
 * Webcam access + device management.
 *
 * Separates pure, testable logic (device filtering, label fallbacks, mirror
 * state) from the browser-only side effects (getUserMedia, attaching to a
 * <video>). The MediaDevices API is injected so tests can run under happy-dom.
 */

export interface CameraDeviceInfo {
  deviceId: string;
  label: string;
}

/** Minimal slice of the MediaDevices API we depend on; injectable for tests. */
export interface MediaDeviceProvider {
  getUserMedia(constraints: MediaStreamConstraints): Promise<MediaStream>;
  enumerateDevices(): Promise<MediaDeviceInfo[]>;
}

/**
 * Map raw device infos to our video-only list, supplying friendly fallback
 * labels (browsers hide labels until permission is granted). Pure + tested.
 */
export function toVideoDeviceList(
  devices: MediaDeviceInfo[],
): CameraDeviceInfo[] {
  const videoInputs = devices.filter((d) => d.kind === "videoinput");
  return videoInputs.map((d, i) => ({
    deviceId: d.deviceId,
    label: d.label && d.label.trim().length > 0 ? d.label : `Camera ${i + 1}`,
  }));
}

/**
 * Choose which device to use. Prefers a previously selected id if still
 * present, otherwise the first available. Returns null when none exist. Pure.
 */
export function pickDevice(
  devices: CameraDeviceInfo[],
  preferredId?: string,
): CameraDeviceInfo | null {
  if (devices.length === 0) return null;
  if (preferredId) {
    const match = devices.find((d) => d.deviceId === preferredId);
    if (match) return match;
  }
  return devices[0];
}

/**
 * Build getUserMedia constraints for a chosen device. When no id is given we
 * request a generic front-facing camera. Pure.
 */
export function buildConstraints(deviceId?: string): MediaStreamConstraints {
  const video: MediaTrackConstraints = {
    width: { ideal: 1280 },
    height: { ideal: 720 },
    facingMode: "user",
  };
  if (deviceId) {
    video.deviceId = { exact: deviceId };
  }
  return { video, audio: false };
}

/**
 * Stateful camera controller. Owns the active stream and selected device, and
 * tracks the mirror flag (selfie view defaults to mirrored).
 */
export class Camera {
  private stream: MediaStream | null = null;
  private currentDeviceId: string | null = null;
  private mirrored = true;

  constructor(
    private readonly media: MediaDeviceProvider = navigator.mediaDevices,
  ) {}

  get isMirrored(): boolean {
    return this.mirrored;
  }

  /** Flip the mirror flag and return the new value. */
  toggleMirror(): boolean {
    this.mirrored = !this.mirrored;
    return this.mirrored;
  }

  setMirror(value: boolean): void {
    this.mirrored = value;
  }

  get activeDeviceId(): string | null {
    return this.currentDeviceId;
  }

  get activeStream(): MediaStream | null {
    return this.stream;
  }

  /**
   * Start (or switch to) a camera. Stops any prior stream first to release the
   * device. Returns the live MediaStream.
   */
  async start(deviceId?: string): Promise<MediaStream> {
    this.stop();
    const stream = await this.media.getUserMedia(buildConstraints(deviceId));
    this.stream = stream;
    this.currentDeviceId = deviceId ?? null;
    return stream;
  }

  /** Enumerate available video input devices (labels populated after start). */
  async listDevices(): Promise<CameraDeviceInfo[]> {
    const devices = await this.media.enumerateDevices();
    return toVideoDeviceList(devices);
  }

  /** Stop the active stream and release tracks. */
  stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
  }

  /** Attach the active stream to a <video> element and await playback. */
  async attachTo(video: HTMLVideoElement): Promise<void> {
    if (!this.stream) {
      throw new Error("Camera not started; call start() first.");
    }
    video.srcObject = this.stream;
    await video.play().catch(() => {
      /* autoplay can reject silently in some browsers; ignore. */
    });
  }
}
