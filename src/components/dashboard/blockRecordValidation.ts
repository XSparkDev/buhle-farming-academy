interface Issue {
  section: string;
  message: string;
  /** Alumni "attention" notes are not blocking, so they never stop a Save. */
  blocking?: boolean;
}

/**
 * The messages a draft record would add to its section, using the section's own
 * submission validator so a block can never save something the submission would
 * then refuse. The validator runs with and without the draft (appended last, so
 * the other rows keep their numbering) and only the difference is reported.
 */
export function draftIssues<T>(
  section: string,
  draft: T,
  others: T[],
  run: (records: T[]) => readonly Issue[]
): string[] {
  const relevant = (records: T[]) =>
    run(records)
      .filter((issue) => issue.section === section && issue.blocking !== false)
      .map((issue) => issue.message);
  const baseline = relevant(others);
  const added: string[] = [];
  for (const message of relevant([...others, draft])) {
    const index = baseline.indexOf(message);
    if (index >= 0) baseline.splice(index, 1);
    else added.push(message.replace(/^[A-Za-z ]+ \d+( - |: )/, ""));
  }
  return added;
}
