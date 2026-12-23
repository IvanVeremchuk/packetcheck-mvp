// One wording for what a check costs, used on /legal, /docs, the FAQ and in the app. It has to match
// backend/main.py: the check is charged at the end, before the answer travels back to the visitor.
// Visitors read "takes from your count", not "charged": most of them are on free checks, and "charged" sounds like money.
const COUNTED =
  "once the answer is ready; a failed check takes none. If you close the page or lose the connection before the answer arrives, it still takes one";
// backend/repeats.py keeps an answer for KEEP_SECONDS (10 minutes). The page keeps the check's number in the
// tab's own storage (lib/backend.ts), so a new tab cannot ask for it: that is why this says "in the same tab".
const SAME_AGAIN = "pressing Try again in the same tab within about 10 minutes brings that answer without using another";
/** FAQ and /legal. */
export const CHARGE_RULE = `An AI check takes 1 check from your count ${COUNTED}; ${SAME_AGAIN}.`;
/** Next to the button that starts a check. */
export const CHARGE_RULE_HERE = `This takes 1 check from your count ${COUNTED}; ${SAME_AGAIN}.`;
/** /docs, for the API: there the next sentences say how a check_id gives the answer again. */
export const CHARGE_RULE_API = `An AI check takes 1 check from your count ${COUNTED}.`;

// Same numbers as MAX_IP_LOOKUPS and MAX_IP_EXPLANATIONS in backend/main.py.
export const MAX_ADDRESSES = 12;
export const MAX_EXPLANATIONS = 3;

// Lookups read IPv4 only (extract_ips in backend/utils.py), so a log or report can hold more than we checked.
export const IPV4_ONLY = "Only IPv4 addresses are read. IPv6 addresses are not checked.";
export const NO_ADDRESSES =
  "No public IPv4 addresses found. IPv6 addresses are not checked yet, so this does not mean the log is clean. No check was used.";

export type AddressCount = { found: number; checked: number };

/** Said above the result, so that a part of a log is never taken for the whole log. */
export function addressSummary({ found, checked }: AddressCount) {
  if (found > checked) {
    return `Only the first ${checked} of ${found} public IPv4 addresses in this log were checked. The other ${found - checked} were not. To check them, paste the part of the log where they appear.`;
  }
  return found === 1 ? "The only public IPv4 address in this log is in the table." : `All ${found} public IPv4 addresses in this log are in the table.`;
}

/** What /scan says about its lookups. "failed" were tried without an answer, "ipv6" are never tried. */
export type Lookups = { found: number; checked: number; failed: number; ipv6: number };

/** Said near every AI second opinion, with or without a table of addresses. */
export function lookupSummary({ found, checked, failed, ipv6 }: Lookups, cut: boolean) {
  const where = cut ? "in the part the AI read" : "in this report";
  const leftOut = found - checked - failed;
  const complete = checked === found && ipv6 === 0;
  const text: string[] = [];

  if (found === 0) text.push(`No public IPv4 addresses ${where}, so none were checked on AbuseIPDB.`);
  else if (found === 1) text.push(`The only public IPv4 address ${where} was ${checked ? "" : "not "}checked on AbuseIPDB.`);
  else if (checked === found) text.push(`All ${found} public IPv4 addresses ${where} were checked on AbuseIPDB.`);
  else if (checked === 0) text.push(`None of the ${found} public IPv4 addresses ${where} were checked on AbuseIPDB.`);
  else text.push(`Only ${checked} of the ${found} public IPv4 addresses ${where} ${checked === 1 ? "was" : "were"} checked on AbuseIPDB.`);

  if (leftOut > 0) text.push(`${leftOut} ${leftOut === 1 ? "was" : "were"} left out: one check covers at most ${MAX_ADDRESSES}.`);
  if (failed > 0) text.push(`${failed} lookup${failed === 1 ? "" : "s"} failed.`);
  text.push(
    ipv6 > 0
      ? `It also has ${ipv6} public IPv6 address${ipv6 === 1 ? ", which was" : "es, which were"} not checked: PacketCheck looks up only IPv4.`
      : "IPv6 addresses are not checked.",
  );
  if (!complete) text.push("Not checked does not mean safe.");
  return { complete, text: text.join(" ") };
}

/** Said near the AI second opinion when the report was too long to send whole. */
export function cutSummary({ readLines, totalLines }: { readLines: number; totalLines: number }) {
  const part =
    readLines > 0
      ? `the first ${readLines} of ${totalLines} lines (not counting blank lines and ordinary connections inside your own computer)`
      : "its beginning";
  return `This report is too long for the AI: it read only ${part}. The rest was not read, and addresses that appear only there were not checked. The free rule check did read the whole report.`;
}
