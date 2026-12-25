import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  isOrgName,
  type MembersPage,
  type OrgProfile,
  type OrgRole,
  TEAM_LIMITS,
  type TeamPage,
  type TeamSummary,
} from "../../lib/org.ts";
import { avatarSchema } from "../../lib/schemas/account.ts";
import { orgOptionsSchema, teamInputSchema } from "../../lib/schemas/org.ts";
import { slugSchema } from "../../lib/schemas/settings.ts";
import type { SettingsResult } from "../../lib/settings-types.ts";
import type { Viewer } from "../../lib/types.ts";
import { currentSession } from "../auth/session.ts";
import {
  createTeam,
  deleteOrg,
  deleteOrgAvatar,
  deleteTeam,
  editTeam,
  loadMembers,
  loadOrgProfile,
  loadTeamPage,
  loadTeams,
  orgRole,
  removeMember,
  renameOrg,
  setMemberPublic,
  setTeamMember,
  setTeamRepo,
  updateOrg,
  uploadOrgAvatar,
} from "../org-calls.ts";
import { unwrap } from "./shared.ts";

/**
 * Profil, Avatar, Mitglieder und Teams einer Organisation im Namen der angemeldeten Person (/orgs/{org} in
 * routers/api/v1/api.go). Ohne Sitzung gibt es die Seiten nicht; Forgejo prüft die Rechte jedes Aufrufs.
 */

const orgSchema = z.object({ org: slugSchema });

async function requireViewer(): Promise<Viewer> {
  const session = await currentSession();
  if (!session) return unwrap<never>({ ok: false, error: "not_found" });
  return session.viewer;
}

/** Die Rolle in der Organisation; ohne Sitzung keine */
export const getOrgRole = createServerFn({ method: "GET" })
  .validator(orgSchema)
  .handler(async ({ data }): Promise<OrgRole> => {
    const session = await currentSession();
    return session ? orgRole(data.org, session.viewer) : null;
  });

export const getOrgProfile = createServerFn({ method: "GET" })
  .validator(orgSchema)
  .handler(async ({ data }): Promise<OrgProfile> => {
    await requireViewer();
    return unwrap(await loadOrgProfile(data.org));
  });

export const saveOrgProfile = createServerFn({ method: "POST" })
  .validator(orgSchema.extend({ changed: orgOptionsSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return updateOrg(data.org, data.changed);
  });

export const setOrgAvatar = createServerFn({ method: "POST" })
  .validator(orgSchema.extend(avatarSchema.shape))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return uploadOrgAvatar(data.org, data.image);
  });

export const removeOrgAvatar = createServerFn({ method: "POST" })
  .validator(orgSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return deleteOrgAvatar(data.org);
  });

/**
 * Umbenennen und Löschen verlangen den bisherigen Namen noch einmal, wie das Löschen im Forgejo-UI
 * (templates/org/settings/delete.tmpl); die API selbst prüft nur, ob die Person Owner ist (reqOrgOwnership)
 */
const confirmedOrgSchema = orgSchema
  .extend({ confirm: z.string().max(100) })
  .refine((value) => value.confirm === value.org, { path: ["confirm"] });

export const renameOrganization = createServerFn({ method: "POST" })
  .validator(confirmedOrgSchema.safeExtend({ name: z.string().trim().refine(isOrgName) }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return renameOrg(data.org, data.name);
  });

export const deleteOrganization = createServerFn({ method: "POST" })
  .validator(confirmedOrgSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return deleteOrg(data.org);
  });

export const getOrgMembers = createServerFn({ method: "GET" })
  .validator(orgSchema)
  .handler(async ({ data }): Promise<MembersPage> => {
    return unwrap(await loadMembers(data.org, await requireViewer()));
  });

export const removeOrgMember = createServerFn({ method: "POST" })
  .validator(orgSchema.extend({ login: slugSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return removeMember(data.org, data.login);
  });

/** Nur die eigene Mitgliedschaft; Forgejo lehnt andere ab (PublicizeMember in routers/api/v1/org/member.go) */
export const setOwnMembershipPublic = createServerFn({ method: "POST" })
  .validator(orgSchema.extend({ public: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    const viewer = await requireViewer();
    return setMemberPublic(data.org, viewer.login, data.public);
  });

const teamIdSchema = z.object({ id: z.number().int().positive() });

export const getOrgTeams = createServerFn({ method: "GET" })
  .validator(orgSchema)
  .handler(async ({ data }): Promise<TeamSummary[]> => {
    const viewer = await requireViewer();
    return unwrap(await loadTeams(data.org, await orgRole(data.org, viewer)));
  });

export const getOrgTeam = createServerFn({ method: "GET" })
  .validator(orgSchema.extend({ team: z.string().min(1).max(TEAM_LIMITS.name) }))
  .handler(async ({ data }): Promise<TeamPage> => {
    const viewer = await requireViewer();
    return unwrap(await loadTeamPage(data.org, data.team, await orgRole(data.org, viewer)));
  });

/** Ohne `id` ein neues Team in der Organisation, sonst das bestehende */
export const saveTeam = createServerFn({ method: "POST" })
  .validator(orgSchema.extend({ id: z.number().int().positive().optional(), input: teamInputSchema }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return data.id === undefined ? createTeam(data.org, data.input) : editTeam(data.id, data.input);
  });

export const removeTeam = createServerFn({ method: "POST" })
  .validator(teamIdSchema)
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return deleteTeam(data.id);
  });

export const changeTeamMember = createServerFn({ method: "POST" })
  .validator(teamIdSchema.extend({ login: slugSchema, add: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return setTeamMember(data.id, data.login, data.add);
  });

export const changeTeamRepo = createServerFn({ method: "POST" })
  .validator(teamIdSchema.extend({ org: slugSchema, repo: slugSchema, add: z.boolean() }))
  .handler(async ({ data }): Promise<SettingsResult> => {
    await requireViewer();
    return setTeamRepo(data.id, data.org, data.repo, data.add);
  });
