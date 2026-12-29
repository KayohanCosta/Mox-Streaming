/** Accept explicit minute:second or hour:minute:second marks entered by the viewer. */
export function parseEmbedTime(value: string): number | null {
  const parts = value.trim().split(":");
  if (parts.length < 2 || parts.length > 3 || !parts.every(p => /^\d{1,4}$/.test(p))) return null;
  const numbers = parts.map(Number);
  if (numbers.slice(1).some(n => n >= 60)) return null;
  const seconds = numbers.reduce((total, n) => total * 60 + n, 0);
  return Number.isSafeInteger(seconds) && seconds <= 24 * 3600 ? seconds : null;
}
export function formatEmbedTime(value: number) {
  const seconds = Math.max(0, Math.floor(value));
  const minutes = Math.floor(seconds / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return minutes >= 60 ? Math.floor(minutes / 60) + ":" + pad(minutes % 60) + ":" + pad(seconds % 60) : minutes + ":" + pad(seconds % 60);
}
