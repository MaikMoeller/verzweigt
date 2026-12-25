import { Link } from "@tanstack/react-router";
import { Menu, Search, X } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { Mode } from "~/lib/preferences.ts";
import type { AppInfo, Viewer } from "~/lib/types.ts";
import { m } from "~/paraglide/messages.js";
import { LazyPalette } from "./LazyPalette.tsx";
import { LogoMark } from "./Logo.tsx";
import { PaletteContext } from "./palette-context.ts";
import { SidebarContent } from "./Sidebar.tsx";
import { Button } from "./ui/button.tsx";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "./ui/dialog.tsx";

/** Seitenleiste links (ab md), auf dem Telefon eine Kopfzeile mit Menü; dazu die Befehlspalette */
export function AppShell({
  app,
  viewer,
  mode,
  children,
}: {
  app: AppInfo;
  viewer: Viewer | null;
  mode: Mode;
  children: ReactNode;
}) {
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <PaletteContext.Provider value={{ open: paletteOpen, setOpen: setPaletteOpen }}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2"
      >
        {m.skip_to_content()}
      </a>
      <div className="flex min-h-dvh">
        <aside className="sticky top-0 hidden h-dvh w-[248px] shrink-0 border-r border-border bg-sidebar md:block">
          <SidebarContent app={app} viewer={viewer} mode={mode} />
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border bg-sidebar px-4 py-2 md:hidden">
            <Link to="/" className="flex items-center gap-2 font-semibold">
              <LogoMark className="size-7" />
              {/* i18n-ignore: Produktname */}
              Verzweigt
            </Link>
            <span className="flex-1" />
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={m.search_placeholder()}
              onClick={() => setPaletteOpen(true)}
            >
              <Search aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon-sm" aria-label={m.nav_menu()} onClick={() => setMenuOpen(true)}>
              <Menu aria-hidden="true" />
            </Button>
          </header>
          <main id="main" className="min-w-0 flex-1">
            {children}
          </main>
        </div>
      </div>
      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <DialogContent
          className="top-4 max-w-sm"
          aria-describedby={undefined}
          onClick={(event) => {
            if ((event.target as HTMLElement).closest("a")) setMenuOpen(false);
          }}
        >
          <DialogTitle className="sr-only">{m.nav_menu()}</DialogTitle>
          <DialogClose asChild>
            <Button variant="ghost" size="icon-sm" aria-label={m.close()} className="absolute top-3 right-3 z-10">
              <X aria-hidden="true" />
            </Button>
          </DialogClose>
          <div className="h-[70dvh] overflow-y-auto overscroll-contain">
            <SidebarContent app={app} viewer={viewer} mode={mode} />
          </div>
        </DialogContent>
      </Dialog>
      <LazyPalette />
    </PaletteContext.Provider>
  );
}
