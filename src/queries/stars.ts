import { queryOptions } from "@tanstack/react-query";
import { listStarred } from "~/server/fns/repo-social.ts";

/** Repos mit einem Stern der angemeldeten Person (Aufbau wie in src/queries/index.ts) */
export const starredQuery = ({ page }: { page: number }) =>
  queryOptions({ queryKey: ["starred", page], queryFn: () => listStarred({ data: { page } }) });
