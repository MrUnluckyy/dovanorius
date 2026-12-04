/** Server clock offset (server - local), updated from every `event` broadcast's server_now. */
let offsetMs = 0;

export function setServerNow(serverIso: string | undefined, sentAtLocal = Date.now()) {
  if (!serverIso) return;
  const t = Date.parse(serverIso);
  if (Number.isFinite(t)) offsetMs = t - sentAtLocal;
}
export function serverNow(): number {
  return Date.now() + offsetMs;
}
export function serverIso(plusMs = 0): string {
  return new Date(serverNow() + plusMs).toISOString();
}
export function msLeft(deadline: string | null): number | null {
  if (!deadline) return null;
  return Math.max(0, Date.parse(deadline) - serverNow());
}
