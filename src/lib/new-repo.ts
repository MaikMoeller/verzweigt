/** Neues Repo, gemeinsam für Server und Browser */

/** Wem das neue Repo gehören kann: die Person selbst oder eine Organisation, in der sie Repos anlegen darf */
export type RepoOwner = { login: string; isOrg: boolean };

/** Was das Formular zur Auswahl braucht; Lizenzen und .gitignore sind die Namen der Vorlagen von Forgejo */
export type NewRepoOptions = {
  owners: RepoOwner[];
  licenses: string[];
  gitignores: string[];
  /** Ob die Instanz den Import erlaubt ([repository] DISABLE_MIGRATIONS) */
  canImport: boolean;
};

export type NewRepoInput = {
  owner: string;
  name: string;
  description: string;
  private: boolean;
  /** Erster Commit mit README; nur dann kommen auch Lizenz und .gitignore dazu */
  init: boolean;
  license: string;
  gitignore: string;
};

export const NEW_REPO_FAILURES = ["name_taken", "name_invalid", "forbidden", "limit", "unknown"] as const;
export type NewRepoFailure = (typeof NEW_REPO_FAILURES)[number];

export type NewRepoResult = { ok: true; owner: string; repo: string } | { ok: false; reason: NewRepoFailure };
