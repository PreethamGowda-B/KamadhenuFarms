import type { Application } from '@prisma/client';

export function indiaDay(date: Date) {
  return new Date(date.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

export type AgentAuthorization = Pick<Application, 'isAuthActive'|'status'|'authValidFrom'|'authValidUntil'>;
export type AuthorizationStatus = 'active' | 'revoked' | 'not-selected' | 'not-started' | 'expired' | 'invalid-dates' | 'not-enabled';

export function authorizationStatus(agent: AgentAuthorization, now = new Date()): AuthorizationStatus {
  if (!agent.isAuthActive || agent.status === 'EXITED') return 'revoked';
  if (!['HIRED', 'SELECTED'].includes(agent.status)) return 'not-selected';
  const today = indiaDay(now);
  const from = agent.authValidFrom?.slice(0,10);
  const until = agent.authValidUntil?.slice(0,10);
  const validDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
  if ((from && !validDate(from)) || (until && !validDate(until)) || (from && until && from > until)) return 'invalid-dates';
  if (from && from > today) return 'not-started';
  if (until && until < today) return 'expired';
  return 'active';
}

export function eligible(agent: AgentAuthorization, now = new Date()) {
  return authorizationStatus(agent, now) === 'active';
}

// Selected applicants are not public representatives until the owner actually enables
// their sales account. Existing hired representatives retain independent field authorization.
export function fieldAuthorizationStatus(agent: AgentAuthorization & {salesPortal?: {enabled:boolean}|null}, now = new Date()): AuthorizationStatus {
  const status = authorizationStatus(agent, now);
  if (status !== 'active') return status;
  return agent.status === 'SELECTED' && !agent.salesPortal?.enabled ? 'not-enabled' : 'active';
}

export const authorizationLabels: Record<AuthorizationStatus,string> = {
  active:'Authorized', revoked:'Revoked', 'not-selected':'Not selected', 'not-started':'Starts later',
  expired:'Expired', 'invalid-dates':'Invalid dates', 'not-enabled':'Awaiting access approval'
};

// Shipping weight includes packing. Commission uses the honey weight on the label.
export function netGrams(lines: { weightVariant: string; quantity: number }[]) {
  return lines.reduce((sum, item) => {
    const parts = /^(\d+(?:\.\d+)?)\s*(kg|g)$/i.exec(item.weightVariant.trim());
    return parts ? sum + Math.round(Number(parts[1]) * (parts[2].toLowerCase() === 'kg' ? 1000 : 1)) * item.quantity : sum;
  }, 0);
}

type Sale = { key: string; number: string; date: Date; channel: 'field'|'online'; grams: number;
  value: number; payment: string; delivery: string };
type Rate = { startsAt: Date; fieldPaise: number; onlinePaise: number };
type Payout = { saleKey: string; amountPaise: number; paidAt: Date|null };

export function salesSummary(sales: Sale[], rates: Rate[], payouts: Payout[], now = new Date()) {
  const today = indiaDay(now);
  const settled = new Map(payouts.map(p => [p.saleKey, p]));
  const schedule = [...rates].sort((a,b) => +b.startsAt - +a.startsAt);
  let daily = 0, monthly = 0, earned = 0, approved = 0, paid = 0, online = 0, field = 0;
  const rows = sales.sort((a,b) => +b.date - +a.date).map(s => {
    const rate = schedule.find(r => r.startsAt <= s.date);
    const perKg = s.channel === 'field' ? rate?.fieldPaise : rate?.onlinePaise;
    const payout = settled.get(s.key);
    const qualifies = s.delivery === 'DELIVERED' && ['PAID','FULLY_PAID'].includes(s.payment)
      && s.value > 0 && s.grams > 0 && s.date <= now;
    const amount = payout?.amountPaise ?? (qualifies && perKg ? Math.round(s.grams * perKg / 1000) : 0);
    const stage = payout?.paidAt ? 'Paid' : payout && !qualifies ? 'On hold' : payout ? 'Approved'
      : amount > 0 ? 'For review' : 'No commission';
    if (qualifies) {
      const day = indiaDay(s.date);
      if (day === today) daily += s.grams;
      if (day.slice(0,7) === today.slice(0,7)) monthly += s.grams;
      if (s.channel === 'online') online += s.value;
      else field += s.value;
      earned += amount;
    }
    if (stage === 'Approved') approved += amount;
    if (stage === 'Paid') paid += amount;
    return {...s, date: indiaDay(s.date), amount, stage, qualifies};
  });
  return { daily: daily/1000, monthly: monthly/1000, earned, approved, paid, online, field, rows };
}
export type Summary = ReturnType<typeof salesSummary>;

