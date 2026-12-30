import { useEffect, useRef, useState, type CSSProperties } from "react";
import { i18n } from "@/locales/i18n";
import { reportSourceBlocked } from "@/services/sourceTransitions";
import { useSourceInputBuffer } from "@/hooks/useSourceInputBuffer";
import { isSourceNumberText } from "./chartSourceFields";

export interface EditableTableCellStyleState {
  editable: boolean;
  active: boolean;
  focused: boolean;
  draftValue: string;
}

export interface EditableNumberTableCellProps {
  className?: string;
  value: string;
  editable: boolean;
  active?: boolean;
  ariaLabel: string;
  domId?: string;
  frameStyle: (state: EditableTableCellStyleState) => CSSProperties;
  inputStyle: (state: EditableTableCellStyleState) => CSSProperties;
  onPreview?: (value: string) => void;
  onCommit?: (value: string) => boolean | void;
  onPendingChange?: (pending: boolean) => void;
  onSourceJump?: (value: string) => void;
  commitBeforeSourceJump?: boolean;
  commitPreviewedValue?: boolean;
  validateValue?: (value: string) => boolean;
  inputMode?: "decimal" | "text";
}

export function EditableNumberTableCell({
  className,
  value,
  editable,
  active = false,
  ariaLabel,
  domId,
  frameStyle,
  inputStyle,
  onPreview,
  onCommit,
  onPendingChange,
  onSourceJump,
  commitBeforeSourceJump = false,
  commitPreviewedValue = false,
  validateValue = isSourceNumberText,
  inputMode = "decimal",
}: EditableNumberTableCellProps) {
  const [validation, setValidation] = useState<string | null>(null);
  const [draftValue, setDraftValue] = useState(value);
  const [focused, setFocused] = useState(false);
  const committedDraftRef = useRef<string | null>(null);
  const discardOnBlurRef = useRef(false);
  const inputRef = useRef(value);
  const previousValueRef = useRef(value);
  const pendingCallback = useRef(onPendingChange); pendingCallback.current = onPendingChange;
  useEffect(() => () => pendingCallback.current?.(false), []);
  const buffer = useSourceInputBuffer({ value: () => inputRef.current,
    projection: [value, editable, onCommit, onSourceJump, onPreview, validateValue, commitBeforeSourceJump],
    pending: () => editable && inputRef.current.trim() !== value.trim(), commit: () => commitDraft() });
  const state = { editable, active, focused, draftValue };

  useEffect(() => {
    if (!buffer.composing() && (inputRef.current === previousValueRef.current || committedDraftRef.current === inputRef.current.trim())) {
      inputRef.current = value; setDraftValue(value); committedDraftRef.current = null;
    }
    previousValueRef.current = value;
  }, [value]);

  const resetDraft = () => {
    inputRef.current = value; buffer.reset();
    setDraftValue(value);
    setValidation(null);
    pendingCallback.current?.(false);
    onPreview?.(value);
  };

  const commitDraft = (): boolean => {
    if (buffer.composing()) return false;
    if (!editable) return true;
    const nextValue = inputRef.current.trim();
    if (nextValue === value.trim() && !commitPreviewedValue) return true;
    if (committedDraftRef.current === nextValue) return true;
    if (!validateValue(nextValue)) {
      setValidation(String(i18n.t("document.input.invalid_number", { label: ariaLabel })));
      return false;
    }
    const committed = onCommit?.(nextValue);
    if (committed !== true) {
      setValidation(String(i18n.t("document.input.field_error", { label: ariaLabel, message: i18n.t("document.error.stale_projection") })));
      return false;
    }
    setValidation(null);
    committedDraftRef.current = nextValue;
    pendingCallback.current?.(false);
    return true;
  };

  const updateDraft = (nextValue: string) => {
    committedDraftRef.current = null;
    inputRef.current = nextValue; buffer.changed();
    pendingCallback.current?.(nextValue.trim() !== value.trim());
    setDraftValue(nextValue);
    if (nextValue.trim() === value.trim()) setValidation(null);
    onPreview?.(validateValue(nextValue.trim()) ? nextValue : value);
  };

  return (
    <div id={domId} className={className} style={frameStyle(state)}>
      <input
        aria-label={ariaLabel}
        aria-invalid={Boolean(validation) || undefined}
        title={validation ?? undefined}
        value={draftValue}
        readOnly={!editable}
        tabIndex={editable ? 0 : -1}
        onFocus={() => { buffer.activate(); setFocused(true); }}
        onCompositionStart={() => buffer.compositionStart()}
        onCompositionEnd={() => buffer.compositionEnd()}
        onBlur={() => {
          setFocused(false);
          if (discardOnBlurRef.current) discardOnBlurRef.current = false;
          else void buffer.flush();
        }}
        onChange={(event) => updateDraft(event.target.value)}
        onContextMenu={(event) => {
          if (!onSourceJump) return;
          event.preventDefault();
          const currentAction = buffer.actionReceipt();
          const submitted = commitBeforeSourceJump || editable ? inputRef.current.trim() : value;
          void buffer.flush().then((accepted) => {
            if (accepted && currentAction()) onSourceJump(submitted);
            else if (!accepted && currentAction()) reportSourceBlocked(Object.assign(new Error("input pending"), { code: "input_pending" }));
          });
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent?.isComposing && !buffer.composing()) {
            event.preventDefault();
            void buffer.flush();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            discardOnBlurRef.current = true;
            resetDraft();
            event.currentTarget.blur();
          }
        }}
        inputMode={inputMode}
        style={{ ...inputStyle(state), ...(validation ? { boxShadow: "inset 0 0 0 1.5px var(--colorPaletteRedBorder2)" } : {}) }}
      />
    </div>
  );
}
