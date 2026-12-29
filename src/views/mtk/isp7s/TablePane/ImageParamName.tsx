import { Badge } from "@fluentui/react-components";
import { useTranslation } from "react-i18next";
import { imageAeParamId } from "@/features/mtk/isp7s/ae/imageParamMatch";

export function ImageParamName({ name, data }: { name: string; data: Readonly<Record<string, string>> }) {
  const { t } = useTranslation();
  const id = imageAeParamId(data.AE_TAG_AEDB_ID);
  return <span className="isp7s-image-param-name">
    <span className="isp7s-image-param-name-text">{name}</span>
    {id !== null && <Badge appearance="tint" size="small" className="isp7s-image-param-id"
      aria-label={t("isp7s.param_match.image_id", { id })} title={t("isp7s.param_match.image_id", { id })}>{id}</Badge>}
  </span>;
}
