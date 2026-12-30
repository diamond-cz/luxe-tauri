import { useEffect, useRef } from "react";
import { Tooltip } from "@fluentui/react-components";
import { Database16Regular, DocumentText16Regular } from "@fluentui/react-icons";
import { useTranslation } from "react-i18next";
import { formatParameterPath } from "@/features/mtk/isp7s/ae/parameterPath";
import type { ToastKind } from "@/components/common/Toast";

export type ParameterFileNotice = { kind: ToastKind; title: string; detail?: string };

/** Two bounded identity labels, never a document/DB reader or a source navigation action. */
export function ParameterFileBadge({ name, path, database = false, onNotice }: {
  name: string; path: string; database?: boolean;
  onNotice?: (notice: ParameterFileNotice) => void;
}) {
  const { t } = useTranslation();
  const current = useRef({ path, mounted: true, request: 0 });
  if (current.current.path !== path) {
    current.current.path = path;
    current.current.request++;
  }
  useEffect(() => {
    current.current.mounted = true;
    return () => { current.current.mounted = false; current.current.request++; };
  }, []);

  const copyPath = async () => {
    if (!current.current.mounted || current.current.path !== path) return;
    const request = ++current.current.request;
    const isCurrent = () => current.current.mounted && current.current.path === path && current.current.request === request;
    try {
      // Scanner paths are canonical. Do not copy labels, parser handles or drive-relative paths.
      if (!/^(?:[a-z]:[\\/]|[\\/]{2}[^\\/]+[\\/][^\\/]+(?:[\\/]|$)|\/[^/])/i.test(path)) throw Error("absolute file path required");
      await navigator.clipboard.writeText(path);
      if (isCurrent()) onNotice?.({ kind: "success", title: t("path_copied_msg"), detail: formatParameterPath(path) });
    } catch {
      if (isCurrent()) onNotice?.({ kind: "error", title: t("isp7s.param_file.copy_failed"), detail: formatParameterPath(path) });
    }
  };
  const Icon = database ? Database16Regular : DocumentText16Regular;
  return <Tooltip relationship="description" positioning="below-start" withArrow
    content={{ className: "isp7s-param-path-tooltip", children: <>
      <span className="isp7s-param-path-value">{formatParameterPath(path)}</span>
      <span className="isp7s-param-path-hint">{t("isp7s.param_file.copy_hint")}</span>
    </> }}>
    <span className="isp7s-param-file" data-source-input-passive data-file-kind={database ? "database" : "header"} tabIndex={0}
      onContextMenu={event => { event.preventDefault(); event.stopPropagation(); void copyPath(); }}
      onKeyDown={event => {
        if (event.key === "ContextMenu" || event.shiftKey && event.key === "F10"
          || (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
          event.preventDefault(); event.stopPropagation(); void copyPath();
        }
      }}>
      <Icon className="isp7s-param-file-icon" aria-hidden />
      <span className="isp7s-param-file-name">{name}</span>
    </span>
  </Tooltip>;
}
