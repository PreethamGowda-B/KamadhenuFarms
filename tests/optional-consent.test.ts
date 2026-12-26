import { describe, it, expect, vi } from 'vitest';
import { applyOptionalConsent } from '@/lib/optional-consent';
describe('combined optional consent', () => {
  it.each(['allow','deny'] as const)('applies %s independently to both trackers', choice => {
    const analytics = vi.fn(), advertising = vi.fn();
    applyOptionalConsent(choice, analytics, advertising);
    expect(analytics).toHaveBeenCalledExactlyOnceWith(choice);
    expect(advertising).toHaveBeenCalledExactlyOnceWith(choice);
  });
});
