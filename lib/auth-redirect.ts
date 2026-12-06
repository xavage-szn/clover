/** Returns the `next` path from a query string when it is a safe in-app path, otherwise "/". */
export function safeNextPath(search: string, fallback = "/") {
  const next = new URLSearchParams(search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
