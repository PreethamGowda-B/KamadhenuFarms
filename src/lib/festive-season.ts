/** Christmas and New Year campaign. End is exclusive, in IST. */
export const FESTIVE_SEASON = {
  code: 'FESTIVE10',
  percent: 10,
  startsAt: '2026-12-24T00:00:00+05:30',
  endsAt: '2027-01-04T00:00:00+05:30',
} as const;

export function isFestiveSeasonActive(now = Date.now()) {
  return now >= Date.parse(FESTIVE_SEASON.startsAt) && now < Date.parse(FESTIVE_SEASON.endsAt);
}
