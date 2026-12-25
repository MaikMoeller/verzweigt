import { Link, type LinkProps } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { m } from "~/paraglide/messages.js";
import { buttonVariants } from "./ui/button.tsx";

/** Letzte Seite, die noch etwas hat; mindestens die erste */
export const lastPageOf = ({ total, limit }: { total: number; limit: number }) => Math.max(1, Math.ceil(total / limit));

/** Vor und zurück mit „Seite x von y“; die Links tragen ?page= und laden beim Hover vor */
export function Pagination({
  page,
  total,
  limit,
  link,
}: {
  page: number;
  total: number;
  limit: number;
  link: (page: number) => LinkProps;
}) {
  const pages = lastPageOf({ total, limit });
  if (pages <= 1) return null;
  return (
    <nav aria-label={m.pagination_label()} className="flex items-center justify-between gap-3 pt-4">
      {page > 1 ? (
        <Link {...link(page - 1)} className={buttonVariants({ variant: "outline", size: "sm" })} rel="prev">
          <ChevronLeft aria-hidden="true" />
          {m.pagination_previous()}
        </Link>
      ) : (
        <span />
      )}
      <span className="text-muted-foreground">{m.pagination_status({ page: String(page), pages: String(pages) })}</span>
      {page < pages ? (
        <Link {...link(page + 1)} className={buttonVariants({ variant: "outline", size: "sm" })} rel="next">
          {m.pagination_next()}
          <ChevronRight aria-hidden="true" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
