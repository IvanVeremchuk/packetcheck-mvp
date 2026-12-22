// One wording for what a check costs, used on /legal, /docs, the FAQ and in the app. It has to match
// backend/main.py: the check is charged at the end, before the answer travels back to the visitor.
export const CHARGE_RULE =
  "A check is charged when the answer is ready. If the check fails, you are not charged. If you close the page or lose the connection before the answer arrives, the check is still used.";

// Same numbers as MAX_IP_LOOKUPS and MAX_IP_EXPLANATIONS in backend/main.py.
export const MAX_ADDRESSES = 12;
export const MAX_EXPLANATIONS = 3;

// Lookups read IPv4 only (extract_ips in backend/utils.py), so a log or report can hold more than we checked.
export const IPV4_ONLY = "Only IPv4 addresses are read. IPv6 addresses are not checked.";
export const NO_ADDRESSES =
  "No public IPv4 addresses found. IPv6 addresses are not checked yet, so this does not mean the log is clean. You were not charged.";

export type AddressCount = { found: number; checked: number };

/** Said above the result, so that a part of a log is never taken for the whole log. */
export function addressSummary({ found, checked }: AddressCount) {
  if (found > checked) {
    return `Only the first ${checked} of ${found} public IPv4 addresses in this log were checked. The other ${found - checked} were not. To check them, paste the part of the log where they appear.`;
  }
  return found === 1 ? "The only public IPv4 address in this log is in the table." : `All ${found} public IPv4 addresses in this log are in the table.`;
}
