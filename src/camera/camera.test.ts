import { describe, it, expect, vi } from "vitest";
import {
  Camera,
  buildConstraints,
  pickDevice,
  toVideoDeviceList,
  type MediaDeviceProvider,
} from "./camera";

function deviceInfo(
  kind: MediaDeviceKind,
  deviceId: string,
  label = "",
): MediaDeviceInfo {
  return {
    kind,
    deviceId,
    label,
    groupId: "g",
    toJSON: () => ({}),
  } as MediaDeviceInfo;
}

describe("toVideoDeviceList", () => {
  it("keeps only video inputs", () => {
    const list = toVideoDeviceList([
      deviceInfo("videoinput", "cam1", "FaceTime"),
      deviceInfo("audioinput", "mic1", "Mic"),
      deviceInfo("audiooutput", "spk1", "Speaker"),
    ]);
    expect(list).toHaveLength(1);
    expect(list[0]).toEqual({ deviceId: "cam1", label: "FaceTime" });
  });

  it("supplies fallback labels when permission hides them", () => {
    const list = toVideoDeviceList([
      deviceInfo("videoinput", "cam1", ""),
      deviceInfo("videoinput", "cam2", "   "),
    ]);
    expect(list.map((d) => d.label)).toEqual(["Camera 1", "Camera 2"]);
  });
});

describe("pickDevice", () => {
  const devices = [
    { deviceId: "a", label: "A" },
    { deviceId: "b", label: "B" },
  ];

  it("returns null with no devices", () => {
    expect(pickDevice([])).toBeNull();
  });

  it("prefers a matching previously-selected id", () => {
    expect(pickDevice(devices, "b")?.deviceId).toBe("b");
  });

  it("falls back to first when preferred is gone", () => {
    expect(pickDevice(devices, "zzz")?.deviceId).toBe("a");
  });

  it("uses first when no preference given", () => {
    expect(pickDevice(devices)?.deviceId).toBe("a");
  });
});

describe("buildConstraints", () => {
  it("omits deviceId when none provided", () => {
    const c = buildConstraints();
    expect(c.audio).toBe(false);
    expect((c.video as MediaTrackConstraints).deviceId).toBeUndefined();
  });

  it("pins exact deviceId when provided", () => {
    const c = buildConstraints("cam7");
    expect((c.video as MediaTrackConstraints).deviceId).toEqual({
      exact: "cam7",
    });
  });
});

function fakeStream(): MediaStream {
  const track = { stop: vi.fn() } as unknown as MediaStreamTrack;
  return {
    getTracks: () => [track],
  } as unknown as MediaStream;
}

function fakeProvider(
  overrides: Partial<MediaDeviceProvider> = {},
): MediaDeviceProvider {
  return {
    getUserMedia: vi.fn(async () => fakeStream()),
    enumerateDevices: vi.fn(async () => [
      deviceInfo("videoinput", "cam1", "FaceTime"),
    ]),
    ...overrides,
  };
}

describe("Camera", () => {
  it("defaults to mirrored and toggles", () => {
    const cam = new Camera(fakeProvider());
    expect(cam.isMirrored).toBe(true);
    expect(cam.toggleMirror()).toBe(false);
    expect(cam.isMirrored).toBe(false);
    cam.setMirror(true);
    expect(cam.isMirrored).toBe(true);
  });

  it("starts a stream and records the device id", async () => {
    const provider = fakeProvider();
    const cam = new Camera(provider);
    const stream = await cam.start("cam1");
    expect(stream).toBeTruthy();
    expect(cam.activeDeviceId).toBe("cam1");
    expect(provider.getUserMedia).toHaveBeenCalledWith(
      buildConstraints("cam1"),
    );
  });

  it("stops the previous stream when switching devices", async () => {
    const first = fakeStream();
    const second = fakeStream();
    const getUserMedia = vi
      .fn()
      .mockResolvedValueOnce(first)
      .mockResolvedValueOnce(second);
    const cam = new Camera(fakeProvider({ getUserMedia }));

    await cam.start("cam1");
    await cam.start("cam2");

    expect(first.getTracks()[0].stop).toHaveBeenCalled();
    expect(cam.activeDeviceId).toBe("cam2");
    expect(cam.activeStream).toBe(second);
  });

  it("lists video devices via the provider", async () => {
    const cam = new Camera(fakeProvider());
    const list = await cam.listDevices();
    expect(list).toEqual([{ deviceId: "cam1", label: "FaceTime" }]);
  });

  it("throws when attaching before start", async () => {
    const cam = new Camera(fakeProvider());
    const video = { play: vi.fn() } as unknown as HTMLVideoElement;
    await expect(cam.attachTo(video)).rejects.toThrow(/not started/);
  });
});
