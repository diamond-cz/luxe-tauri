import { useState } from "react";
import { Save24Regular } from "@fluentui/react-icons";
import {
  groupSourceButtonStyle,
} from "./styles";

export function FaceTableSaveButton({
  dirty, hideWhenClean = false, onSave, className,
}: {
  dirty: boolean;
  hideWhenClean?: boolean;
  className?: string;
  onSave?: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (hideWhenClean && !dirty) return null;
  return (
    <button
      type="button"
      className={className}
      style={{ ...groupSourceButtonStyle(!dirty || Boolean(onSave)), ...(!dirty ? { cursor: "default" } : {}), position: "relative" }}
      data-clean-save={!dirty ? "true" : undefined}
      disabled={!dirty || !onSave || saving}
      title={error ?? (dirty ? "保存表格修改" : "表格未修改")}
      data-source-input-barrier
      aria-label={dirty ? "保存表格修改" : "表格未修改"}
      onClick={() => {
        if (!onSave) return;
        setSaving(true);
        setError(null);
        void onSave().catch((reason) => setError(reason instanceof Error ? reason.message : String(reason)))
          .finally(() => setSaving(false));
      }}
    >
      <Save24Regular className="h-4 w-4" />
      {dirty && <span style={{ position: "absolute", top: -4, right: -2, color: "var(--colorPaletteRedForeground1)", fontWeight: 700 }}>*</span>}
    </button>
  );
}
