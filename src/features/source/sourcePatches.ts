/** A source projection identifies the exact session/version and decoded UTF-8 bytes. */
export interface SourceFieldPatch {
  startUtf8: number;
  endUtf8: number;
  expectedText: string;
  text: string;
}
export interface SourcePatchTransaction {
  sessionId: number;
  revision: number;
  patches: SourceFieldPatch[];
}

/** Validate every change before applying any. Byte ranges are end-exclusive. */
export function applySourcePatches(text: string, transaction: SourcePatchTransaction, sessionId: number, revision: number, maxResultBytes = Infinity): string {
  if (transaction.sessionId !== sessionId || transaction.revision !== revision) throw new Error("stale-source-projection");
  if (transaction.patches.length > 4096) throw new Error("source-patch-budget");
  const encoded = new TextEncoder().encode(text);
  const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
  const patches = [...transaction.patches].sort((a, b) => a.startUtf8 - b.startUtf8);
  let end = 0;
  let lastInsertion = -1;
  const spans: Array<{ start: number; end: number; text: string }> = [];
  for (const patch of patches) {
    if (!Number.isSafeInteger(patch.startUtf8) || !Number.isSafeInteger(patch.endUtf8)
      || patch.startUtf8 < end || patch.startUtf8 === lastInsertion || patch.startUtf8 < 0 || patch.endUtf8 < patch.startUtf8 || patch.endUtf8 > encoded.length)
      throw new Error("invalid-source-patch-range");
    let prefix: string, expected: string;
    try {
      prefix = decoder.decode(encoded.subarray(0, patch.startUtf8));
      expected = decoder.decode(encoded.subarray(patch.startUtf8, patch.endUtf8));
      decoder.decode(encoded.subarray(patch.endUtf8));
    } catch { throw new Error("invalid-source-patch-boundary"); }
    if (expected !== patch.expectedText) throw new Error("source-patch-token-mismatch");
    spans.push({ start: prefix.length, end: prefix.length + expected.length, text: patch.text });
    end = patch.endUtf8;
    lastInsertion = patch.startUtf8 === patch.endUtf8 ? patch.startUtf8 : -1;
  }
  const resultUnits = spans.reduce((units, span) => units + span.text.length - (span.end - span.start), text.length);
  if (!Number.isSafeInteger(resultUnits) || resultUnits * 2 > maxResultBytes)
    throw Object.assign(new Error("document-text-capacity"), { code: "capacity" });
  let result = text;
  for (const span of spans.reverse()) result = result.slice(0, span.start) + span.text + result.slice(span.end);
  return result;
}

/** Compatibility adapter for existing field editors: derive one exact changed span
 * from the rendered snapshot, never from a newer store text. */
export function sourceTextTransaction(before: string, after: string, sessionId: number, revision: number): SourcePatchTransaction {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  // Avoid splitting a surrogate pair while translating DOM UTF-16 positions.
  if (start > 0 && /[\uD800-\uDBFF]/.test(before[start - 1])) start--;
  let oldEnd = before.length, newEnd = after.length;
  while (oldEnd > start && newEnd > start && before[oldEnd - 1] === after[newEnd - 1]) { oldEnd--; newEnd--; }
  if (oldEnd < before.length && oldEnd > start && /[\uD800-\uDBFF]/.test(before[oldEnd - 1])) { oldEnd++; newEnd++; }
  const encoder = new TextEncoder();
  return { sessionId, revision, patches: [{ startUtf8: encoder.encode(before.slice(0, start)).length,
    endUtf8: encoder.encode(before.slice(0, oldEnd)).length,
    expectedText: before.slice(start, oldEnd), text: after.slice(start, newEnd) }] };
}
