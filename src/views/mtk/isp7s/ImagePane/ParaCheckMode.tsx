import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@fluentui/react-components";
import { Save24Regular } from "@fluentui/react-icons";

import { useSourceInputBuffer } from "@/hooks/useSourceInputBuffer";
import { parseCppFile, type Isp7sSchemaRoot } from "@/ipc/cppParser";
import type { FieldEntry } from "@/types/cpp_parser";
import type { Isp7sSourceEditorBinding } from "./contracts";
import { metricHeaderBackground } from "./chartSurfaceStyles";
import { isParaCheckNumber, locateParaCheckField } from "./paraCheckSource";

interface Props {
  filePath: string;
  schema: Isp7sSchemaRoot;
  tomlData: Record<string, string>;
  sourceEditor: Isp7sSourceEditorBinding | null;
  toneMode?: boolean;
}

interface SourceSnapshot {
  sessionId: number;
  revision: number;
  filePath: string;
  importRevision: number;
  text: string;
  fields: FieldEntry[];
}

/** Comparison table: 关键字 | 图片3A (read only) | 参数文件 (shared source draft). */
export function ParaCheckMode({ filePath, schema, tomlData, sourceEditor, toneMode = false }: Props) {
  const { t } = useTranslation();
  const items = useMemo(() => (toneMode ? schema.tone_para_check : schema.para_check)?.items ?? [], [schema, toneMode]);
  const sourceName = filePath.split(/[\\/]/).filter(Boolean).at(-1) || t("isp7s.compare.no_file");
  const [snapshot, setSnapshot] = useState<SourceSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingEdit, setPendingEdit] = useState(false);
  const trackPendingEdit = useCallback((flush: (() => Promise<boolean>) | null) => {
    setPendingEdit(Boolean(flush));
  }, []);
  const editorRef = useRef(sourceEditor);
  editorRef.current = sourceEditor;
  const resolveFilePath = sourceEditor?.resolveFilePath;
  const sourceText = sourceEditor?.text;
  const importRevision = sourceEditor?.importRevision;
  const sessionId = sourceEditor?.sessionId;
  const revision = sourceEditor?.revision;

  useEffect(() => { trackPendingEdit(null); }, [filePath, importRevision, trackPendingEdit]);

  useEffect(() => {
    if (!filePath || !resolveFilePath || sourceText === undefined || importRevision === undefined || sessionId === undefined || revision === undefined) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    parseCppFile(resolveFilePath).then((parsed) => {
      if (!cancelled) {
        setSnapshot({ filePath, importRevision, sessionId, revision, text: sourceText, fields: parsed.fields });
        setError(null);
      }
    }).catch((reason) => {
      if (!cancelled) setError(reason instanceof Error ? reason.message : String(reason));
    }).finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => { cancelled = true; };
  }, [filePath, resolveFilePath, sourceText, importRevision, sessionId, revision]);

  const currentSnapshot = snapshot?.filePath === filePath && snapshot.importRevision === importRevision
    && snapshot.sessionId === sessionId && snapshot.revision === revision ? snapshot : null;
  const rows = useMemo(() => items.map((item) => {
    const field = currentSnapshot?.fields.find((candidate) => candidate.path === item.cpp_path) ?? null;
    const target = field && sourceText !== undefined && currentSnapshot
      ? locateParaCheckField(currentSnapshot.text, sourceText, field) : null;
    const cppValue = target?.value ?? field?.value ?? "—";
    const tomlValue = item.toml_key ? tomlData[item.toml_key] ?? "—" : "-";
    return {
      ...item, field, cppValue, tomlValue,
      editable: Boolean(target && sourceEditor),
      match: toneMode && !item.toml_key || cppValue !== "—" && tomlValue !== "—" && cppValue === tomlValue,
      dirty: Boolean(field && target && sourceEditor && currentSnapshot
        && locateParaCheckField(currentSnapshot.text, sourceEditor.savedText, field)?.value !== target.value),
    };
  }), [items, currentSnapshot, sourceText, sourceEditor, tomlData, toneMode]);
  const dirty = pendingEdit || rows.some((row) => row.dirty);
  const tableRowCount = 1 + rows.length + (items.length === 0 ? 1 : 0);
  const sourceStatus = items.length > 0 && !currentSnapshot
    ? !filePath ? `请先导入 ${sourceName} 参数文件` : loading ? "正在加载参数…" : "等待源码草稿加载…" : "";
  const columnTextWidth = Math.max(1, ...rows.flatMap((row) => [
    row.label.length / (toneMode ? 0.42 : 0.3),
    row.tomlValue.length / (toneMode ? 0.29 : 0.35),
    row.cppValue.length / (toneMode ? 0.29 : 0.35),
  ]), 4 / (toneMode ? 0.29 : 0.35));
  const tableFontSize = `min(11px, ${50 / tableRowCount}cqh, ${90 / (columnTextWidth * 0.62)}cqw)`;
  const currentRowStyle = { ...rowStyle, gridTemplateColumns: toneMode ? "42% 29% 29%" : "30% 35% 35%" };

  const commitCell = (field: FieldEntry, value: string): boolean => {
    const editor = editorRef.current;
    if (!editor || !currentSnapshot || editor.filePath !== currentSnapshot.filePath
      || editor.importRevision !== currentSnapshot.importRevision || editor.sessionId !== currentSnapshot.sessionId
      || editor.revision !== currentSnapshot.revision) return false;
    const target = locateParaCheckField(currentSnapshot.text, currentSnapshot.text, field);
    if (!target || !isParaCheckNumber(value)) return false;
    const encoder = new TextEncoder();
    const accepted = editor.onPatch({ sessionId: currentSnapshot.sessionId, revision: currentSnapshot.revision,
      patches: [{ startUtf8: encoder.encode(currentSnapshot.text.slice(0, target.start)).length,
        endUtf8: encoder.encode(currentSnapshot.text.slice(0, target.end)).length,
        expectedText: target.value, text: value }] });
    if (!accepted) return false;
    setError(null);
    return true;
  };

  const jumpToCell = (label: string, field: FieldEntry) => {
    const editor = editorRef.current;
    if (!editor || !currentSnapshot || editor.filePath !== currentSnapshot.filePath
      || editor.importRevision !== currentSnapshot.importRevision || editor.sessionId !== currentSnapshot.sessionId) return;
    const target = locateParaCheckField(currentSnapshot.text, editor.getText(), field);
    if (!target) { setError("无法定位对应源码数值，请等待源码同步后重试"); return; }
    editor.onSourceJump(`${sourceName}.${label}`, {
      paths: [field.path], line_ranges: [[field.line, field.line]], jump_to: "first", highlight: "ranges",
    }, { selection: target.selection });
  };

  return (
    <div className="flex h-full min-h-0 min-w-0 overflow-hidden">
      <section style={cardStyle} aria-label={`${sourceName} 参数对比表`} aria-busy={Boolean(filePath && !currentSnapshot)}>
        <div style={headerStyle}>
          <strong className="min-w-0 truncate" style={{ fontSize: 12, fontWeight: 700, fontFamily: "var(--luxe-font-monospace)" }}>{sourceName}</strong>
          <span role="status" aria-live="polite" className="min-w-0 truncate text-xs" style={{ color: "var(--colorNeutralForeground3)" }}>{sourceStatus}</span>
          <Button
            appearance="subtle"
            size="small"
            data-source-input-barrier
            aria-label={saving ? `正在保存 ${sourceName}` : `保存 ${sourceName} 修改`}
            title={saving ? `正在保存 ${sourceName}` : `保存 ${sourceName} 修改`}
            disabled={!dirty || !sourceEditor || saving}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              const editor = editorRef.current;
              if (!editor) return;
              setSaving(true);
              setError(null);
              void editor.onSave().catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)))
                .finally(() => setSaving(false));
            }}
            style={{ ...saveButtonStyle, color: dirty && !saving ? "var(--colorBrandForeground1)" : undefined }}
            icon={<span className="relative inline-flex items-center justify-center">
              <Save24Regular className="h-4 w-4" />
              {dirty && <span aria-hidden="true" className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full"
                style={{ background: "var(--colorPaletteRedForeground1)" }} />}
            </span>}
          />
        </div>
        {error && <div role="alert" className="px-3 py-2 text-xs" style={{ color: "var(--colorPaletteRedForeground1)" }}>{error}</div>}
        <div style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden", containerType: "size" }}>
        <table style={{ ...tableStyle, gridTemplateRows: `repeat(${tableRowCount}, minmax(0, 1fr))`, fontSize: tableFontSize }}>
          <thead style={{ display: "contents" }}>
            <tr style={currentRowStyle}><Th>关键字</Th><Th>图片3A</Th><Th>参数文件</Th></tr>
          </thead>
          <tbody style={{ display: "contents" }}>
            {rows.map((row, rowIndex) => (
              <tr key={row.cpp_path} style={{ ...currentRowStyle, background: rowIndex % 2 === 0 ? "var(--colorNeutralBackground1)" : "var(--colorNeutralBackground2)" }}>
                <td style={{ ...cellStyle, background: "var(--hs-weight-bv-bg)", color: "var(--normal-sheet-palegreen-fg)", fontWeight: 700 }}>{row.label}</td>
                <td style={{ ...cellStyle, ...comparisonTextStyle(!row.match) }}>{row.tomlValue}</td>
                <td style={{ ...cellStyle, padding: 0 }}>
                  <ParameterCell
                    key={`${filePath}:${importRevision}:${row.cpp_path}`}
                    value={row.cppValue}
                    label={row.label}
                    imageValue={row.tomlValue}
                    sourceName={sourceName}
                    editable={row.editable}
                    onPendingEdit={trackPendingEdit}
                    onCommit={(value) => row.field ? commitCell(row.field, value) : false}
                    onSourceJump={() => { if (row.field) jumpToCell(row.label, row.field); }}
                  />
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr style={currentRowStyle}><td colSpan={3} style={{ ...cellStyle, gridColumn: "1 / -1" }}>Isp7s.toml 未配置 {toneMode ? "[[tone_para_check.items]]" : "[[para_check.items]]"}</td></tr>}
          </tbody>
        </table>
        </div>
      </section>
    </div>
  );
}

function ParameterCell({ value, label, imageValue, sourceName, editable, onCommit, onSourceJump, onPendingEdit }: {
  value: string;
  label: string;
  imageValue: string;
  sourceName: string;
  editable: boolean;
  onCommit: (value: string) => boolean;
  onSourceJump: () => void;
  onPendingEdit: (flush: (() => Promise<boolean>) | null) => void;
}) {
  const [inputValue, setInputValue] = useState(value);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef(value);
  const committedRef = useRef<string | null>(null);
  const buffer = useSourceInputBuffer({ value: () => inputRef.current,
    projection: [value, editable, onCommit, onSourceJump, label, sourceName],
    pending: () => editable && inputRef.current.trim() !== value.trim(), commit: () => commit() });
  const previousValueRef = useRef(value);
  useEffect(() => {
    if (!buffer.composing() && (inputRef.current === previousValueRef.current || committedRef.current === inputRef.current.trim())) {
      inputRef.current = value; setInputValue(value); committedRef.current = null;
    }
    previousValueRef.current = value;
  }, [value]);
  const reset = () => { inputRef.current = value; setInputValue(value); committedRef.current = null; buffer.reset(); onPendingEdit(null); };
  const commit = () => {
    if (buffer.composing()) return false;
    const next = inputRef.current.trim();
    if (committedRef.current === next) return true;
    if (!editable || next === value) { onPendingEdit(null); return true; }
    if (!isParaCheckNumber(next) || onCommit(next) !== true) return false;
    committedRef.current = next;
    onPendingEdit(null);
    return true;
  };
  return (
    <input
      aria-label={`${sourceName} ${label} 参数文件`}
      value={inputValue}
      readOnly={!editable}
      tabIndex={editable ? 0 : -1}
      onFocus={() => { buffer.activate(); setFocused(true); }}
      onBlur={() => { setFocused(false); void buffer.flush(); }}
      onCompositionStart={() => buffer.compositionStart()}
      onCompositionEnd={() => buffer.compositionEnd()}
      onChange={(event) => {
        committedRef.current = null;
        buffer.changed();
        inputRef.current = event.target.value;
        setInputValue(event.target.value);
        onPendingEdit(event.target.value.trim() !== value ? buffer.flush : null);
      }}
      onContextMenu={(event) => {
        event.preventDefault(); event.stopPropagation();
        const currentAction = buffer.actionReceipt();
        void buffer.flush().then((accepted) => { if (accepted && currentAction()) onSourceJump(); });
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing && !buffer.composing()) { event.preventDefault(); void buffer.flush(); }
        if (event.key === "Escape") { event.preventDefault(); reset(); event.currentTarget.blur(); }
      }}
      inputMode="decimal"
      style={{
        width: "100%", height: "100%", minWidth: 0, minHeight: 0, boxSizing: "border-box", padding: "0 2px",
        border: "none", outline: "none", background: "transparent", font: "inherit", textAlign: "center",
        ...comparisonTextStyle(imageValue !== "-" && (inputValue === "—" || imageValue === "—" || inputValue !== imageValue)),
        boxShadow: focused && editable ? "inset 0 0 0 1.5px var(--colorBrandForeground1)" : undefined,
        cursor: editable ? "text" : "default",
      }}
    />
  );
}

function Th({ children }: { children: ReactNode }) {
  return <th style={{ ...cellStyle, background: "var(--hs-weight-bv-bg)", color: "var(--normal-sheet-palegreen-fg)", fontWeight: 900 }}>{children}</th>;
}

function comparisonTextStyle(highlight: boolean): CSSProperties {
  return { color: highlight ? "var(--colorPaletteRedForeground1)" : "var(--colorNeutralForeground2)", fontWeight: highlight ? 600 : 400 };
}

const cardStyle: CSSProperties = {
  display: "flex", flexDirection: "column", width: "100%", height: "100%", minWidth: 0, minHeight: 0,
  borderRadius: 0, overflow: "hidden", background: "var(--colorNeutralBackground1)",
};
const headerStyle: CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, height: 32, flexShrink: 0, padding: "0 8px 0 10px",
  background: metricHeaderBackground,
  color: "var(--colorNeutralForeground1)",
};
const saveButtonStyle: CSSProperties = {
  width: 32, minWidth: 32, height: 32, padding: 0, flexShrink: 0,
};
const tableStyle: CSSProperties = {
  display: "grid", width: "100%", height: "100%", minWidth: 0, minHeight: 0, boxSizing: "border-box",
  borderTop: "1px solid var(--normal-sheet-line)", borderLeft: "1px solid var(--normal-sheet-line)",
  fontFamily: "var(--luxe-font-monospace)", fontVariantNumeric: "tabular-nums",
};
const rowStyle: CSSProperties = {
  display: "grid", minHeight: 0, minWidth: 0,
};
const cellStyle: CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "center", minHeight: 0, minWidth: 0,
  padding: "0 2px", textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", lineHeight: 1.2,
  borderRight: "1px solid var(--normal-sheet-line)", borderBottom: "1px solid var(--normal-sheet-line)",
};
