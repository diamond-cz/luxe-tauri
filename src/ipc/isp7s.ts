import { call } from "./client";
import type { Isp7sAeDirectory } from "@/types/isp7s";

export const scanIsp7sAeDirectory = (path: string) => call<Isp7sAeDirectory>("scan_isp7s_ae_directory", { path });
