import type { FieldEntry } from "@/types/cpp_parser";

const CPP_NUMBER = /^[-+]?(?:0[xX][\da-fA-F]+|0[bB][01]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?[uUlLfF]*$/;
const CPP_TOKENS = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|(?<![\w.])[-+]?(?:0[xX][\da-fA-F]+|0[bB][01]+|\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?[uUlLfF]*(?![\w.])/g;

interface SourceToken { value: string; start: number; end: number; columnStart: number; columnEnd: number; before: string; after: string }
interface SourceLine { text: string; offset: number; tokens: SourceToken[]; structure: string; tokenIndexes: Map<string, number> }
const sourceLineCache = new Map<string, SourceLine[]>();

export function isParaCheckNumber(value: string): boolean {
  if (!CPP_NUMBER.test(value)) return false;
  const literal = value.replace(/[uUlL]+$/, "");
  return /^[-+]?0[xX][\da-fA-F]+$/.test(literal)
    || /^[-+]?0[bB][01]+$/.test(literal)
    || Number.isFinite(Number(literal.replace(/[fF]$/, "")));
}

function sourceLines(text: string): SourceLine[] {
  const cached = sourceLineCache.get(text);
  if (cached) return cached;
  let offset = 0;
  const lines = text.split("\n").map((line): SourceLine => {
    const result = { text: line, offset, tokens: [], structure: "", tokenIndexes: new Map<string, number>() };
    offset += line.length + 1;
    return result;
  });
  let lineIndex = 0, cursor = 0, previousCode = "";
  let pending: SourceToken | undefined;
  for (const match of text.matchAll(CPP_TOKENS)) {
    const gap = text.slice(cursor, match.index!).trim();
    if (gap) {
      if (pending) { pending.after = gap[0]; pending = undefined; }
      previousCode = gap.at(-1)!;
    }
    cursor = match.index! + match[0].length;
    if (match[0].startsWith("//") || match[0].startsWith("/*")) continue;
    if (!CPP_NUMBER.test(match[0])) {
      if (pending) { pending.after = match[0][0]; pending = undefined; }
      previousCode = match[0].at(-1)!;
      continue;
    }
    while (lineIndex + 1 < lines.length && lines[lineIndex + 1].offset <= match.index!) lineIndex++;
    const start = match.index! - lines[lineIndex].offset;
    const token: SourceToken = { value: match[0], start, end: start + match[0].length,
      columnStart: 0, columnEnd: 0, before: previousCode, after: "" };
    if (pending) pending.after = match[0][0];
    lines[lineIndex].tokens.push(token); pending = token; previousCode = match[0].at(-1)!;
  }
  if (pending) pending.after = text.slice(cursor).trimStart()[0] ?? "";
  const encoder = new TextEncoder();
  for (const line of lines) {
    let position = 0, byteOffset = 0;
    line.structure = line.tokens.map((token, index) => {
      const prefix = line.text.slice(position, token.start);
      byteOffset += encoder.encode(prefix).length;
      token.columnStart = byteOffset;
      byteOffset += encoder.encode(token.value).length;
      token.columnEnd = byteOffset;
      line.tokenIndexes.set(`${token.columnStart}:${token.columnEnd}`, index);
      position = token.end;
      return `${prefix}\u0000`;
    }).join("") + line.text.slice(position);
  }
  if (sourceLineCache.size >= 3) sourceLineCache.delete(sourceLineCache.keys().next().value!);
  sourceLineCache.set(text, lines);
  return lines;
}

/** Match the parser's byte range first; then follow that token through numeric edits. */
export function locateParaCheckField(snapshot: string, current: string, field: FieldEntry) {
  const original = sourceLines(snapshot)[field.line - 1];
  const line = sourceLines(current)[field.line - 1];
  if (!original || !line || original.structure !== line.structure) return null;
  const ordinal = original.tokenIndexes.get(`${field.column_start}:${field.column_end}`);
  const token = ordinal === undefined ? undefined : line.tokens[ordinal];
  if (!token) return null;
  return {
    value: token.value,
    start: line.offset + token.start,
    end: line.offset + token.end,
    selection: {
      line: field.line,
      value: token.value,
      ordinal: ordinal!,
      columnStart: token.columnStart,
      columnEnd: token.columnEnd,
    },
  };
}

/** Conservative numeric-literal-only update: comments, directives, indexes,
 * operators and line/token structure must stay unchanged. Reuses the existing
 * three-text line index; it is not a second document/parse cache. */
export function sameNumericSourceStructure(before: string, after: string): boolean {
  if (before === after) return true;
  const left = sourceLines(before), right = sourceLines(after);
  if (left.length !== right.length) return false;
  let directive = false;
  for (let line = 0; line < left.length; line++) {
    const a = left[line], b = right[line];
    directive ||= /^\s*#/.test(a.text);
    if (a.structure !== b.structure || a.tokens.length !== b.tokens.length || directive && a.text !== b.text) return false;
    for (let index = 0; index < a.tokens.length; index++) {
      const token = a.tokens[index], next = b.tokens[index];
      if (token.value === next.value) continue;
      // Do not treat array bounds/designators or expressions as value-only edits.
      const literal = (item: SourceToken) => /[,{=]/.test(item.before) && /[,};]/.test(item.after);
      if (!isParaCheckNumber(token.value) || !isParaCheckNumber(next.value) || !literal(token) || !literal(next)) return false;
    }
    directive = directive && /\\\s*$/.test(a.text);
  }
  return true;
}

/** Rebase proven numeric field ranges onto the exact current UTF-8 text. */
export function projectParaCheckFields(before: string, after: string, fields: readonly FieldEntry[]): FieldEntry[] | null {
  if (!sameNumericSourceStructure(before, after)) return null;
  const projected: FieldEntry[] = [];
  for (const field of fields) {
    const original = locateParaCheckField(before, before, field), current = locateParaCheckField(before, after, field);
    if (!original || original.value !== field.value || !current || !isParaCheckNumber(current.value)) return null;
    projected.push({ ...field, value: current.value, column_start: current.selection.columnStart, column_end: current.selection.columnEnd });
  }
  return projected;
}

export function replaceParaCheckField(snapshot: string, current: string, field: FieldEntry, value: string): string | null {
  if (!isParaCheckNumber(value)) return null;
  const target = locateParaCheckField(snapshot, current, field);
  return target ? current.slice(0, target.start) + value + current.slice(target.end) : null;
}
