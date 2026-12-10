/** Labels for the server's per-payment `tenderKind`; `null` means ordinary recorded money. */
export function tenderLabel(kind?: string | null, reservation?: { fixtureOrigin?: string | null } | null) {
  if (kind === 'sample') return 'Created by setup · no money was received';
  if (kind === 'unknown') return 'Older record · how it was taken isn’t recorded';
  // Real money recorded on a setup sample stay stays real money.
  if (reservation?.fixtureOrigin) return 'Recorded on a stay created by setup';
  if (kind === 'manual') return 'Recorded manually · not provider-verified';
  return null;
}

/** A payment provider's stored code as a name a person reads: pp_stripe_stripe is Stripe. */
export function providerLabel(code?: string | null) {
  if (!code) return 'Manual';
  if (code === 'pp_system_default' || code === 'manual') return 'Recorded by staff';
  const name = /^pp_([a-z0-9]+)/.exec(code)?.[1] || code;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** Whether a payment's money counts as real money in totals. */
export function isRealTender(kind?: string | null) {
  return kind !== 'sample';
}
