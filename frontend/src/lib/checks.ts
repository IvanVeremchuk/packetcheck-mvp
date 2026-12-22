// One wording for what a check costs, used on /legal, /docs, the FAQ and in the app. It has to match
// backend/main.py: the check is charged at the end, before the answer travels back to the visitor.
export const CHARGE_RULE =
  "A check is charged when the answer is ready. If the check fails, you are not charged. If you close the page or lose the connection before the answer arrives, the check is still used.";
