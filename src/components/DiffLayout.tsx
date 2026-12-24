import { FolderTree } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { cn } from "~/lib/cn.ts";
import type { DiffFile } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { DiffTree } from "./DiffTree.tsx";
import { Button } from "./ui/button.tsx";
import { Dialog, DialogContent, DialogTitle } from "./ui/dialog.tsx";

/**
 * Baum der Dateien links neben dem Diff; wo der Platz fehlt, hinter einem Knopf im Dialog. Nebeneinander (`wide`)
 * braucht der Diff mehr Breite, dort bleibt der Baum länger im Dialog. Bei einer einzigen Datei nur der Diff.
 */
export function DiffLayout({
  files,
  wide,
  onSelect,
  viewed,
  children,
}: {
  files: DiffFile[];
  wide: boolean;
  onSelect: (file: DiffFile) => void;
  viewed?: ReadonlySet<string>;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const chosen = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  if (files.length < 2) return children;
  return (
    <div
      className={cn("grid gap-4", wide ? "2xl:grid-cols-[260px_minmax(0,1fr)]" : "xl:grid-cols-[260px_minmax(0,1fr)]")}
    >
      <div className={cn("sticky top-4 hidden max-h-[calc(100dvh-2rem)] self-start", wide ? "2xl:grid" : "xl:grid")}>
        <DiffTree files={files} viewed={viewed} onSelect={onSelect} />
      </div>
      <div className={wide ? "2xl:hidden" : "xl:hidden"}>
        <Button ref={button} type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
          <FolderTree aria-hidden="true" />
          {m.diff_tree_open()}
        </Button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent
            aria-describedby={undefined}
            // Nach der Auswahl geht der Fokus zur Datei, sonst zurück zum Knopf
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!chosen.current) button.current?.focus();
              chosen.current = false;
            }}
          >
            <div className="flex flex-col gap-3 p-4">
              <DialogTitle className="text-[15px] font-semibold">{m.diff_tree_label()}</DialogTitle>
              <DiffTree
                files={files}
                viewed={viewed}
                className="h-[50vh]"
                onSelect={(file) => {
                  chosen.current = true;
                  setOpen(false);
                  onSelect(file);
                }}
              />
            </div>
          </DialogContent>
        </Dialog>
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
