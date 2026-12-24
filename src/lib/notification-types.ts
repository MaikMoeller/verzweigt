export type NotificationType = "issue" | "pull" | "commit" | "repository";

export type Notification = {
  id: number;
  unread: boolean;
  pinned: boolean;
  type: NotificationType;
  title: string;
  /** open, closed oder merged; leer bei Commits und Repos */
  state: string;
  owner: string;
  repo: string;
  /** Nummer des Issues oder Pull Requests, sonst null */
  number: number | null;
  updatedAt: string;
};
