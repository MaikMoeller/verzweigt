import { isReservedRepoName } from "../fork-types.ts";
import { slugSchema } from "./settings.ts";

export const forkNameSchema = slugSchema.refine((name) => !isReservedRepoName(name));
