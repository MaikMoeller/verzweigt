import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { deployKeySchema, names, tagRuleSchema } from "../../lib/schemas/access.ts";
import { repoSchema, slugSchema } from "../../lib/schemas/settings.ts";
import { COLLABORATOR_PERMISSIONS, PUSH_MODES, type SettingsResult } from "../../lib/settings-types.ts";
import { currentSession } from "../auth/session.ts";
import { forgejo } from "../forgejo/client.ts";
import { toBranchProtectionOption } from "../settings.ts";
import { settingsCall } from "../settings-calls.ts";
import { unwrap } from "./shared.ts";

/**
 * Zugriff auf ein Repo im Namen der angemeldeten Person: Mitarbeitende, Teams, Deploy Keys, Branch- und Tag-Schutz.
 * Forgejo verlangt Admin-Rechte (reqAdmin in routers/api/v1/api.go) und lehnt sonst ab; Gründe über settingsFailure.
 */

async function requireSession() {
  if (!(await currentSession())) unwrap({ ok: false, error: "forbidden" });
}

const NO_CONTENT = { parseAs: "text" } as const;

/** Hinzufügen und Recht ändern sind derselbe Aufruf (AddCollaborator in routers/api/v1/repo/collaborators.go) */
export const setCollaborator = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ login: slugSchema, permission: z.enum(COLLABORATOR_PERMISSIONS) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().PUT("/repos/{owner}/{repo}/collaborators/{collaborator}", {
        params: { path: { owner: data.owner, repo: data.repo, collaborator: data.login } },
        body: { permission: data.permission },
        ...NO_CONTENT,
      }),
    );
  });

export const removeCollaborator = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ login: slugSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().DELETE("/repos/{owner}/{repo}/collaborators/{collaborator}", {
        params: { path: { owner: data.owner, repo: data.repo, collaborator: data.login } },
        ...NO_CONTENT,
      }),
    );
  });

/** Teams einer Organisation; das Recht legt das Team fest, nicht das Repo (changeRepoTeam in routers/api/v1/repo/teams.go) */
export const setTeam = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ team: z.string().trim().min(1).max(255), add: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    const params = { path: { owner: data.owner, repo: data.repo, team: data.team } };
    return settingsCall(() =>
      data.add
        ? forgejo().PUT("/repos/{owner}/{repo}/teams/{team}", { params, ...NO_CONTENT })
        : forgejo().DELETE("/repos/{owner}/{repo}/teams/{team}", { params, ...NO_CONTENT }),
    );
  });

/** Forgejo prüft den Schlüssel selbst (CheckPublicKeyString in models/asymkey/ssh_key_parse.go) */
export const addDeployKey = createServerFn({ method: "POST" })
  .validator(repoSchema.extend(deployKeySchema.shape))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().POST("/repos/{owner}/{repo}/keys", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: { title: data.title, key: data.key, read_only: data.readOnly },
      }),
    );
  });

export const deleteDeployKey = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ id: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().DELETE("/repos/{owner}/{repo}/keys/{id}", {
        params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        ...NO_CONTENT,
      }),
    );
  });

const branchRuleSchema = z.object({
  pushMode: z.enum(PUSH_MODES),
  pushUsers: names,
  pushDeployKeys: z.boolean(),
  requiredApprovals: z.number().int().min(0).max(100),
  dismissStaleApprovals: z.boolean(),
  ignoreStaleApprovals: z.boolean(),
  blockOnRejectedReviews: z.boolean(),
  blockOnOfficialReviewRequests: z.boolean(),
  blockOnOutdatedBranch: z.boolean(),
  enableStatusCheck: z.boolean(),
  statusCheckContexts: names,
  requireSignedCommits: z.boolean(),
  protectedFilePatterns: z.string().max(4096),
  unprotectedFilePatterns: z.string().max(4096),
  applyToAdmins: z.boolean(),
});

/** Regelname: ein Branch oder ein Glob-Muster wie release/* (IsRuleNameSpecial in models/git/protected_branch.go) */
const ruleName = z.string().trim().min(1).max(255);

export const createBranchRule = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ name: ruleName, rule: branchRuleSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().POST("/repos/{owner}/{repo}/branch_protections", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: { rule_name: data.name, ...toBranchProtectionOption(data.rule) },
      }),
    );
  });

/** Der Regelname lässt sich über die API nicht ändern (EditBranchProtectionOption hat kein rule_name) */
export const editBranchRule = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ name: ruleName, rule: branchRuleSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().PATCH("/repos/{owner}/{repo}/branch_protections/{name}", {
        params: { path: { owner: data.owner, repo: data.repo, name: data.name } },
        body: toBranchProtectionOption(data.rule),
      }),
    );
  });

export const deleteBranchRule = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ name: ruleName }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().DELETE("/repos/{owner}/{repo}/branch_protections/{name}", {
        params: { path: { owner: data.owner, repo: data.repo, name: data.name } },
        ...NO_CONTENT,
      }),
    );
  });

export const createTagRule = createServerFn({ method: "POST" })
  .validator(repoSchema.and(tagRuleSchema))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().POST("/repos/{owner}/{repo}/tag_protections", {
        params: { path: { owner: data.owner, repo: data.repo } },
        body: { name_pattern: data.pattern, whitelist_usernames: data.users, whitelist_teams: data.teams },
      }),
    );
  });

export const deleteTagRule = createServerFn({ method: "POST" })
  .validator(repoSchema.extend({ id: z.number().int().min(1) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireSession();
    return settingsCall(() =>
      forgejo().DELETE("/repos/{owner}/{repo}/tag_protections/{id}", {
        params: { path: { owner: data.owner, repo: data.repo, id: data.id } },
        ...NO_CONTENT,
      }),
    );
  });
