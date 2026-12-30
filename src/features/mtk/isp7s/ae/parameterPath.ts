/** UI text only. Never use this value as a document identity or an I/O path. */
export function formatParameterPath(path: string): string {
  // Only translate known DOS/UNC forms, not device or volume namespaces.
  if (/^\\\\\?\\[a-z]:\\/i.test(path)) return path.slice(4);
  if (/^\\\\\?\\UNC\\[^\\]+\\[^\\]+(?:\\|$)/i.test(path)) return `\\\\${path.slice(8)}`;
  return path;
}
