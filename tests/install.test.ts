import { describe, expect, it } from "vitest";
import { installMode, isIOS, isIOSNotSafari, isStandalone } from "@/lib/install";

const UA = {
  iphoneSafari: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
  iphoneChrome: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/126.0.6478.153 Mobile/15E148 Safari/604.1",
  iphoneFirefox: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/127.0 Mobile/15E148 Safari/605.1.15",
  iphoneEdge: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) EdgiOS/126.2592.87 Version/17.0 Mobile/15E148 Safari/604.1",
  ipadOldUA: "Mozilla/5.0 (iPad; CPU OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.0 Mobile/15E148 Safari/604.1",
  ipadOsAsMac: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  macSafari: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15",
  androidChrome: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
  desktopFirefox: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:127.0) Gecko/20100101 Firefox/127.0",
};

describe("isIOS", () => {
  it("recognises iPhone, iPad and iPod user agents", () => {
    expect(isIOS(UA.iphoneSafari)).toBe(true);
    expect(isIOS(UA.iphoneChrome)).toBe(true);
    expect(isIOS(UA.ipadOldUA)).toBe(true);
    expect(isIOS("Mozilla/5.0 (iPod touch; CPU iPhone OS 15_0 like Mac OS X)")).toBe(true);
  });
  it("recognises an iPad that calls itself a Mac, but not a real Mac", () => {
    expect(isIOS(UA.ipadOsAsMac, "MacIntel", 5)).toBe(true);
    expect(isIOS(UA.macSafari, "MacIntel", 0)).toBe(false);
    expect(isIOS(UA.macSafari, "MacIntel", 1)).toBe(false);
  });
  it("is false for Android and desktop browsers", () => {
    expect(isIOS(UA.androidChrome, "Linux armv81", 5)).toBe(false);
    expect(isIOS(UA.desktopFirefox, "Win32", 0)).toBe(false);
  });
});

describe("isIOSNotSafari", () => {
  it("spots Chrome, Firefox and Edge on iOS", () => {
    expect(isIOSNotSafari(UA.iphoneChrome)).toBe(true);
    expect(isIOSNotSafari(UA.iphoneFirefox)).toBe(true);
    expect(isIOSNotSafari(UA.iphoneEdge)).toBe(true);
  });
  it("is false for Safari", () => {
    expect(isIOSNotSafari(UA.iphoneSafari)).toBe(false);
    expect(isIOSNotSafari(UA.ipadOldUA)).toBe(false);
  });
});

describe("isStandalone", () => {
  it("is true from the display-mode query or from iOS's navigator.standalone", () => {
    expect(isStandalone({ displayModeStandalone: true })).toBe(true);
    expect(isStandalone({ displayModeStandalone: false, navigatorStandalone: true })).toBe(true);
  });
  it("is false in a browser tab", () => {
    expect(isStandalone({ displayModeStandalone: false })).toBe(false);
    expect(isStandalone({ displayModeStandalone: false, navigatorStandalone: false })).toBe(false);
  });
});

describe("installMode", () => {
  const base = { standalone: false, installed: false, dismissed: false, ios: false, promptAvailable: false };
  it("shows the Install button once the browser offers a prompt", () => {
    expect(installMode({ ...base, promptAvailable: true })).toBe("prompt");
  });
  it("shows the Share steps on iPhone, where there is no prompt", () => {
    expect(installMode({ ...base, ios: true })).toBe("ios");
  });
  it("hides on a device that can't install (not iOS, no prompt)", () => {
    expect(installMode(base)).toBe("hidden");
  });
  it("hides when running from the home screen", () => {
    expect(installMode({ ...base, standalone: true, ios: true })).toBe("hidden");
    expect(installMode({ ...base, standalone: true, promptAvailable: true })).toBe("hidden");
  });
  it("hides after installing, and after Not now", () => {
    expect(installMode({ ...base, installed: true, promptAvailable: true })).toBe("hidden");
    expect(installMode({ ...base, installed: true, ios: true })).toBe("hidden");
    expect(installMode({ ...base, dismissed: true, promptAvailable: true })).toBe("hidden");
    expect(installMode({ ...base, dismissed: true, ios: true })).toBe("hidden");
  });
});
