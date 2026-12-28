// Compatibility facade; the table consumes the feature rules/loader directly.
export { parseImageSortNumber, sortImageRows, type ImageSortDirection } from "@/features/mtk/isp7s/imageTable/sortRules";
export { createImageTableSortLoader, IMAGE_SORT_BATCH_SIZE, type ImageSortContext, type ImageSortSnapshot } from "@/features/mtk/isp7s/imageTable/sortLoader";
