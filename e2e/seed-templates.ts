import { readFile } from "node:fs/promises";
import type { Api } from "./seed.ts";
import { writeFile } from "./seed-pulls.ts";

/** Pfad der Formular-Vorlage aus e2e/templates im Repo, zugleich `?template=` */
export const BUG_TEMPLATE = ".forgejo/issue_template/bug.yaml";

const read = (name: string) => readFile(new URL(`./templates/${name}`, import.meta.url), "utf8");

/** Vorlagen für Issues auf main: ein Formular, eine aus Markdown und eine Konfiguration ohne leere Issues */
export async function seedTemplates(admin: Api, repo: string): Promise<void> {
  const files = [
    { path: BUG_TEMPLATE, content: await read("bug.yaml") },
    {
      path: ".forgejo/issue_template/feature.md",
      content: "---\nname: Feature\nabout: An idea\ntitle: ''\n---\n\n## What should change?\n",
    },
    { path: ".forgejo/issue_template/config.yaml", content: await read("config.yaml") },
  ];
  // Nacheinander: jede Datei ist ein Commit auf demselben Branch
  for (const file of files) await writeFile(admin, { repo, branch: "main", ...file, message: `Add ${file.path}` });
}
