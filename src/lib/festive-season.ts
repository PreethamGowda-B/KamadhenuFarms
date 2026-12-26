/** Christmas and New Year campaign. End is exclusive, in IST. */
export const FESTIVE_SEASON = {
  enabled: true,
  code: 'FESTIVE10',
  percent: 10,
  startsAt: '2026-12-24T00:00:00+05:30',
  endsAt: '2027-01-04T00:00:00+05:30',
} as const;

export function isFestiveSeasonActive(now = Date.now()) {
  return FESTIVE_SEASON.enabled && now >= Date.parse(FESTIVE_SEASON.startsAt) && now < Date.parse(FESTIVE_SEASON.endsAt);
}

// One code per order. A shopper can explicitly substitute a referral or reward.
export function checkoutCoupon(requested: unknown) {
  const code = typeof requested === 'string' ? requested.trim().toUpperCase() : '';
  return code || (isFestiveSeasonActive() ? FESTIVE_SEASON.code : '');
}
