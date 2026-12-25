/**
 * Lang laufende Aufgaben im Speicher des Servers. Der Import eines Repos dauert so lange wie das Klonen, und die API von
 * Forgejo antwortet erst danach; ein Proxy vor Verzweigt würde die Anfrage des Browsers vorher abbrechen. `start` wartet
 * deshalb nur kurz und meldet sonst `null`, das Ergebnis holt `find`. Fertige Ergebnisse bleiben eine Weile stehen.
 */
export function createJobs<T>({ waitMs, keepMs }: { waitMs: number; keepMs: number }) {
  const jobs = new Map<string, { result: T | null }>();

  const start = async (key: string, run: () => Promise<T>): Promise<T | null> => {
    const job: { result: T | null } = { result: null };
    jobs.set(key, job);
    const finished = run().then((result) => {
      job.result = result;
      setTimeout(() => {
        if (jobs.get(key) === job) jobs.delete(key);
      }, keepMs).unref();
      return result;
    });
    return Promise.race([finished, new Promise<null>((resolve) => setTimeout(() => resolve(null), waitMs).unref())]);
  };

  /** Ergebnis, `null` solange die Aufgabe läuft, `undefined` ohne eine solche Aufgabe */
  const find = (key: string): T | null | undefined => jobs.get(key)?.result;

  return { start, find };
}
