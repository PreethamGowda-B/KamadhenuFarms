export type OptionalChoice = 'allow' | 'deny';
/** A quick choice applies the same explicit decision independently to both trackers. */
export function applyOptionalConsent(choice: OptionalChoice, analytics: (choice: OptionalChoice) => void, advertising: (choice: OptionalChoice) => void) {
  try { analytics(choice); } finally { advertising(choice); }
}
