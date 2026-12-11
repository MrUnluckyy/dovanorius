/** A short vibration on phones that support it (Android). Sound was dropped. */
export function buzz(ms = 12) {
  if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(ms);
}
