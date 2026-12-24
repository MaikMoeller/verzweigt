import {
  AppWindow,
  Ban,
  Bot,
  Building2,
  FolderSync,
  GitBranch,
  KeyRound,
  type LucideIcon,
  Mail,
  Settings,
  Tag,
  UserRound,
  Users,
  Webhook,
  Workflow,
} from "lucide-react";
import { m } from "~/paraglide/messages.js";

type Section = {
  key: string;
  to: string;
  label: () => string;
  icon: LucideIcon;
  /** Nur für Owner der Organisation; Mitglieder sehen die übrigen Abschnitte */
  ownerOnly?: true;
};

/**
 * Die Unterseiten der Einstellungen eines Repos, an einer Stelle: Navigation (SettingsNav) und die
 * Reihenfolge. Eine neue Unterseite braucht hier einen Eintrag und eine Route unter
 * src/routes/$owner/$repo/settings/.
 */
export const SETTINGS_SECTIONS = [
  { key: "general", to: "/$owner/$repo/settings", label: m.settings_general, icon: Settings },
  {
    key: "collaboration",
    to: "/$owner/$repo/settings/collaboration",
    label: m.settings_collaboration,
    icon: Users,
  },
  {
    key: "branches",
    to: "/$owner/$repo/settings/branches",
    label: m.settings_branches,
    icon: GitBranch,
  },
  { key: "tags", to: "/$owner/$repo/settings/tags", label: m.settings_tags, icon: Tag },
  { key: "hooks", to: "/$owner/$repo/settings/hooks", label: m.settings_hooks, icon: Webhook },
  { key: "keys", to: "/$owner/$repo/settings/keys", label: m.settings_keys, icon: KeyRound },
  {
    key: "mirrors",
    to: "/$owner/$repo/settings/mirrors",
    label: m.settings_mirrors,
    icon: FolderSync,
  },
  {
    key: "actions",
    to: "/$owner/$repo/settings/actions",
    label: m.settings_actions,
    icon: Workflow,
  },
] as const satisfies readonly Section[];

export type SettingsSection = (typeof SETTINGS_SECTIONS)[number];

/**
 * Einstellungen einer Organisation und der angemeldeten Person, wie in Forgejo unter /org/{org}/settings und
 * /user/settings. Bei der Person liegen E-Mails in Forgejo unter „account“, SSH- und GPG-Schlüssel gemeinsam unter
 * „keys“; „Agenten verbinden“ hat sein Gegenstück in den Tokens unter „applications“, neben den OAuth2-Anwendungen.
 * Mitglieder und Teams liegen in Forgejo neben den Einstellungen (/org/{org}/members und /org/{org}/teams); Verzweigt
 * zeigt sie hier auch Mitgliedern, die keine Owner sind, `forgejo` nennt dort den Pfad unter /org/{org}.
 */
export const ORG_SETTINGS_SECTIONS = [
  {
    key: "profile",
    to: "/org/$org/settings",
    label: m.settings_profile,
    icon: Building2,
    ownerOnly: true,
  },
  { key: "members", to: "/org/$org/settings/members", label: m.org_members, icon: UserRound },
  { key: "teams", to: "/org/$org/settings/teams", label: m.settings_teams, icon: Users },
  {
    key: "labels",
    to: "/org/$org/settings/labels",
    label: m.labels_title,
    icon: Tag,
    ownerOnly: true,
  },
  {
    key: "hooks",
    to: "/org/$org/settings/hooks",
    label: m.settings_hooks,
    icon: Webhook,
    ownerOnly: true,
  },
  {
    key: "actions",
    to: "/org/$org/settings/actions",
    label: m.settings_actions,
    icon: Workflow,
    ownerOnly: true,
  },
] as const satisfies readonly Section[];

export const USER_SETTINGS_SECTIONS = [
  { key: "profile", to: "/user/settings", label: m.settings_profile, icon: UserRound },
  { key: "emails", to: "/user/settings/emails", label: m.settings_emails, icon: Mail },
  { key: "keys", to: "/user/settings/keys", label: m.settings_user_keys, icon: KeyRound },
  {
    key: "applications",
    to: "/user/settings/applications",
    label: m.settings_applications,
    icon: AppWindow,
  },
  { key: "blocked", to: "/user/settings/blocked", label: m.settings_blocked, icon: Ban },
  { key: "actions", to: "/user/settings/actions", label: m.settings_actions, icon: Workflow },
  { key: "agents", to: "/user/settings/agents", label: m.settings_agents, icon: Bot },
] as const satisfies readonly Section[];

export type NavSection = Section;
