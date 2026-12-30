import { useEffect, useRef, useState } from "react";
import { reportSourceBlocked } from "@/services/sourceTransitions";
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
  const dismissFeedback = useRef<(() => void) | null>(null);
  const request = useRef(0), inFlight = useRef(false);
  useEffect(() => () => { request.current++; }, []);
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
        if (!onSave || inFlight.current) return;
        inFlight.current = true;
        const ticket = ++request.current;
        const current = () => request.current === ticket;
        setSaving(true);
        void onSave().then(() => {
          if (current()) { setError(null); dismissFeedback.current?.(); dismissFeedback.current = null; }
        }).catch((reason) => {
          if (current()) setError(reportSourceBlocked(reason, dismiss => { dismissFeedback.current = dismiss; }));
        }).finally(() => { if (current()) { inFlight.current = false; setSaving(false); } });
      }}
    >
      <Save24Regular className="h-4 w-4" />
      {dirty && <span style={{ position: "absolute", top: -4, right: -2, color: "var(--colorPaletteRedForeground1)", fontWeight: 700 }}>*</span>}
    </button>
  );
}
