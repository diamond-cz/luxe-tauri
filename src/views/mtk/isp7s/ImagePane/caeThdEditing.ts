import type { FieldEntry } from "@/types/cpp_parser";
import type { SourcePatchTransaction } from "@/features/source/sourcePatches";
import { brightToneNumber, type BrightToneThdPaths, type BrightToneThdTable } from "@/features/mtk/isp7s/ae/brightToneThd";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { locateParaCheckField, sameNumericSourceStructure } from "./paraCheckSource";

export interface CaeSourceReference {
  origin?: Pick<Isp7sSourceEditorBinding, "filePath" | "importRevision" | "sessionId" | "revision" | "text">;
}
export interface CaeThdSource extends CaeSourceReference {
  table: BrightToneThdTable;
  paths: BrightToneThdPaths;
  fields: { bv: FieldEntry[]; b2d: FieldEntry[]; values: FieldEntry[]; sizes: FieldEntry[] };
}
export type CaeThdTarget = { kind: "bv" | "b2d" | "values"; index: number };
export interface CaeThdCell {
  field: FieldEntry;
  value: string;
}
export interface CaeGainEditing {
  cell: (index: number) => CaeThdCell | null;
  commit: (index: number, value: string) => boolean;
  jump: (index: number, label: string) => void;
}
export interface CaeThdEditing {
  table: BrightToneThdTable;
  dirty: boolean;
  cell: (target: CaeThdTarget) => CaeThdCell | null;
  commit: (target: CaeThdTarget, value: string) => boolean;
  jump: (target: CaeThdTarget, label: string) => void;
}

export function sameCaeThdDocument(source: CaeSourceReference, editor: Isp7sSourceEditorBinding): boolean {
  const origin = source.origin;
  return Boolean(origin && origin.filePath === editor.filePath && origin.importRevision === editor.importRevision && origin.sessionId === editor.sessionId);
}

export function caeThdField(source: CaeThdSource, target: CaeThdTarget): FieldEntry | null {
  if (!Number.isSafeInteger(target.index) || target.index < 0) return null;
  return source.fields[target.kind][target.index] ?? null;
}

export function projectCaeSourceField(source: CaeSourceReference, editor: Isp7sSourceEditorBinding, field: FieldEntry) {
  if (!source.origin || !sameCaeThdDocument(source, editor)) return null;
  const before = locateParaCheckField(source.origin.text, source.origin.text, field);
  const target = locateParaCheckField(source.origin.text, editor.text, field);
  if (!before || before.value !== field.value || !target || !Number.isFinite(brightToneNumber(target.value))) return null;
  const saved = locateParaCheckField(source.origin.text, editor.savedText, field);
  return { field, value: target.value, dirty: !saved || saved.value !== target.value };
}

/** Numeric edits may move byte columns, but may never change the surrounding source structure. */
export function projectCaeThdSource(source: CaeThdSource, editor: Isp7sSourceEditorBinding) {
  if (!sameCaeThdDocument(source, editor) || !source.origin || !sameNumericSourceStructure(source.origin.text, editor.text)) return null;
  const original = source.origin.text;
  for (const field of source.fields.sizes) {
    const target = locateParaCheckField(original, editor.text, field);
    if (!target || brightToneNumber(target.value) !== brightToneNumber(field.value)) return null;
  }
  const cells = new Map<string, CaeThdCell>();
  let dirty = false;
  for (const group of [source.fields.bv, source.fields.b2d, source.fields.values]) for (const field of group) {
    const cell = projectCaeSourceField(source, editor, field);
    if (!cell) return null;
    cells.set(field.path, cell);
    if (cell.dirty) dirty = true;
  }
  const cell = (target: CaeThdTarget) => {
    const field = caeThdField(source, target);
    return field ? cells.get(field.path) ?? null : null;
  };
  const numeric = (kind: CaeThdTarget["kind"], index: number) => brightToneNumber(cell({ kind, index })?.value);
  const bv = source.table.bv.map((_, index) => numeric("bv", index));
  const b2d = source.table.b2d.map((_, index) => numeric("b2d", index));
  const values = bv.map((_, row) => b2d.map((_, column) => numeric("values", row * b2d.length + column)));
  const table: BrightToneThdTable = { bv, b2d, values };
  if (bv.every(value => value === 0) && b2d.every(value => value === 0) && values.every(row => row.every(value => value === 0))) table.zeroInitialized = true;
  return { table, dirty, cell };
}

export function caeSourceFieldPatch(source: CaeSourceReference, editor: Isp7sSourceEditorBinding, field: FieldEntry, nextValue: string): SourcePatchTransaction | null {
  const value = nextValue.trim();
  if (!source.origin || !sameCaeThdDocument(source, editor) || editor.getText() !== editor.text || !Number.isFinite(brightToneNumber(value))) return null;
  const location = locateParaCheckField(source.origin.text, editor.text, field);
  if (!location || !Number.isFinite(brightToneNumber(location.value))) return null;
  const encoder = new TextEncoder();
  return { sessionId: editor.sessionId, revision: editor.revision,
    patches: [{ startUtf8: encoder.encode(editor.text.slice(0, location.start)).length,
      endUtf8: encoder.encode(editor.text.slice(0, location.end)).length, expectedText: location.value, text: value }] };
}

export function caeThdPatch(source: CaeThdSource, editor: Isp7sSourceEditorBinding, target: CaeThdTarget, nextValue: string): SourcePatchTransaction | null {
  const field = caeThdField(source, target);
  return field ? caeSourceFieldPatch(source, editor, field, nextValue) : null;
}

export function jumpCaeSourceField(source: CaeSourceReference, editor: Isp7sSourceEditorBinding, field: FieldEntry, label: string): boolean {
  if (!source.origin || !sameCaeThdDocument(source, editor)) return false;
  const location = locateParaCheckField(source.origin.text, editor.getText(), field);
  if (!location) return false;
  editor.onSourceJump(label, { paths: [field.path], line_ranges: [[field.line, field.line]], jump_to: "first", highlight: "ranges" }, { selection: location.selection });
  return true;
}

export function jumpCaeThdCell(source: CaeThdSource, editor: Isp7sSourceEditorBinding, target: CaeThdTarget, label: string): boolean {
  const field = caeThdField(source, target);
  return Boolean(field && jumpCaeSourceField(source, editor, field, label));
}
