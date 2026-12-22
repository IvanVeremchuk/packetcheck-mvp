// What an AbuseIPDB result means, in plain words. "Nothing reported" is only for zero reports: a low
// score, even 0, can still have reports behind it.
const count = (reports: number) => `${reports} report${reports === 1 ? "" : "s"}`;

/** Short form for a table cell. `reports` is missing when the server could not tell. */
export function reportCount(reports?: number | null) {
  if (reports == null) return "";
  return reports === 0 ? "no reports" : count(reports);
}

export function scoreMeaning(score: number, reports?: number | null) {
  if (score > 0) {
    const from = reports ? ` from ${count(reports)} in the last 90 days` : "";
    const advice = score >= 50 ? "Treat this address as risky." : "That is not proof of an attack, but treat this address with care.";
    return `Reported for abuse: score ${score} of 100${from}. ${advice}`;
  }
  if (reports == null) return "Abuse score 0 of 100. The number of reports is not known.";
  if (reports === 0) return "Nothing reported in the last 90 days. That does not prove the address is safe.";
  return `Abuse score 0 of 100, but it has ${count(reports)} in the last 90 days. That is low, but not the same as nothing reported.`;
}
