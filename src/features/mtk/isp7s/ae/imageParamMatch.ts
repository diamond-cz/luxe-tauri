import type { Isp7sAeHeader } from "@/types/isp7s";

export type AeParamMatch =
  | { kind: "no-image" | "loading" | "no-directory" | "missing" | "invalid"; id: null }
  | { kind: "unmatched"; id: number }
  | { kind: "candidate"; id: number; header: Isp7sAeHeader };

/** Match only the exact AEDB tag; never borrow another EXIF ID or guess a file. */
export function matchImageAeParam(headers: readonly Isp7sAeHeader[], imagePath: string | null,
  data: Readonly<Record<string, string>>, pending: boolean): AeParamMatch {
  if (!imagePath) return { kind: "no-image", id: null };
  if (pending) return { kind: "loading", id: null };
  if (headers.length === 0) return { kind: "no-directory", id: null };
  const raw = data.AE_TAG_AEDB_ID?.trim();
  if (!raw) return { kind: "missing", id: null };
  const id = Number(raw);
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 0 || id > 0xffff_ffff) return { kind: "invalid", id: null };
  const header = headers.find(candidate => candidate.param_id === id);
  return header ? { kind: "candidate", id, header } : { kind: "unmatched", id };
}

export type AeParamMatchStatus = { kind: Exclude<AeParamMatch["kind"], "candidate"> | "selecting" | "matched" | "manual" | "blocked"; id: number | null };
export type SelectAeParam = (id: number, isCurrent?: () => boolean) => Promise<boolean>;
