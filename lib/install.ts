// When and how to offer "put Hangtime on your home screen". Pure, so it can be tested with sample user agents.

export const INSTALLED_KEY = "hangtime:installed";
export const DISMISSED_KEY = "hangtime:install-dismissed";

/** iPhone, iPad and iPod, including iPadOS 13+ which reports itself as a Mac but has a touch screen. */
export function isIOS(ua: string, platform = "", maxTouchPoints = 0): boolean {
  return /iPhone|iPad|iPod/.test(ua) || (platform === "MacIntel" && maxTouchPoints > 1);
}

/** Chrome, Firefox or Edge on iOS (Add to Home Screen works there from iOS 16.4, but the Share button is elsewhere). */
export function isIOSNotSafari(ua: string): boolean {
  return /CriOS|FxiOS|EdgiOS/.test(ua);
}

/** Already running from the home screen: the display-mode media query, or iOS's own `navigator.standalone`. */
export function isStandalone(opts: { displayModeStandalone: boolean; navigatorStandalone?: boolean }): boolean {
  return opts.displayModeStandalone || opts.navigatorStandalone === true;
}

export type InstallMode = "hidden" | "prompt" | "ios";

/**
 * What the install card should do. Hidden when the app is already running from the home screen, has been installed
 * on this device, or was dismissed here. Otherwise: the iPhone steps on iOS, the Install button when the browser has
 * offered an install prompt, and nothing for a device that can't install at all (no prompt, not iOS).
 */
export function installMode(s: { standalone: boolean; installed: boolean; dismissed: boolean; ios: boolean; promptAvailable: boolean }): InstallMode {
  if (s.standalone || s.installed || s.dismissed) return "hidden";
  if (s.ios) return "ios";
  return s.promptAvailable ? "prompt" : "hidden";
}
