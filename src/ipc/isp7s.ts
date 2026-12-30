import { call } from "./client";
import type { Isp7sAeDirectory, Isp7sToneGroup } from "@/types/isp7s";

export const scanIsp7sToneDirectory = (path: string, group: Isp7sToneGroup) =>
  call<Isp7sAeDirectory>("scan_isp7s_ae_directory", { path, group });

export const scanIsp7sAeDirectory = (path: string) => call<Isp7sAeDirectory>("scan_isp7s_ae_directory", { path });
