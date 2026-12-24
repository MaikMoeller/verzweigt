import { createHash } from "node:crypto";
import type { DiffFile } from "../lib/types.ts";

/**
 * Abdruck eines Patches, an dem der Browser merkt, dass sich eine als angesehen markierte Datei geändert hat. Die
 * Zeile „index“ mit den Blobs zählt nicht mit: Sie ändert sich auch, wenn nur der Ziel-Branch an anderer Stelle der
 * Datei weiterläuft. Bei Binärdateien ist sie das Einzige, was eine Änderung zeigt, dort bleibt sie. Ohne Patch
 * (Diff über 8 MB) zählt `ref`, die Datei gilt dann nach jedem Push als offen.
 */
export function patchDigest(file: DiffFile, ref: string): string {
  const text = !file.patch ? ref : file.binary ? file.patch : file.patch.replace(/^index .*\n/m, "");
  return createHash("sha256").update(text).digest("hex").slice(0, 16);
}
