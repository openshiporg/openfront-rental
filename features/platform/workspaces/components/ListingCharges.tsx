import { Landmark, ReceiptText } from 'lucide-react';

import { Checkbox, Disclosure, Field, Select, TextInput } from '@/features/platform/operations/components/FormControls';
import { GuardedForm } from '@/features/platform/operations/components/GuardedForm';
import { MoneyInput } from '@/features/platform/operations/components/MoneyInput';
import { Section, StatusBadge } from '@/features/platform/operations/components/PlatformUI';
import { SubmitButton } from '@/features/platform/operations/components/SubmitButton';
import { formatMoney } from '@/features/platform/operations/lib/operations';
import { addListingFeeAction, addListingTaxAction, updateListingFeeAction, updateListingTaxAction } from '../actions/catalogWorkspaces';

type Fee = { id: string; name: string; feeType?: string | null; calculation?: string | null; amountCents?: number | null; percentageBasisPoints?: number | null; taxable?: boolean | null; required?: boolean | null; isActive?: boolean | null };
type Tax = { id: string; name: string; jurisdiction?: string | null; registrationNumber?: string | null; rateBasisPoints: number; isInclusive?: boolean | null; isActive?: boolean | null };

const feeTypes = [['cleaning', 'Cleaning'], ['service', 'Service'], ['pet', 'Pet'], ['extra_guest', 'Extra guest'], ['resort', 'Resort'], ['custom', 'Other']];
const calculations = [['fixed', 'Once per stay'], ['per_night', 'Per night'], ['per_guest', 'Per guest'], ['percentage', 'Percent of the nightly total']];
const perLabel: Record<string, string> = { fixed: 'per stay', per_night: 'a night', per_guest: 'per guest' };

function feeLabel(fee: Fee, currency: string) {
  if (fee.calculation === 'percentage') return `${(fee.percentageBasisPoints || 0) / 100}% of the nightly total`;
  return `${formatMoney(fee.amountCents || 0, currency)} ${perLabel[fee.calculation || 'fixed'] || 'per stay'}`;
}

function activeBadge(active?: boolean | null) {
  return <StatusBadge tone={active ? 'success' : 'neutral'} label={active ? 'Active' : 'Inactive'} />;
}

function FeeFields({ listingId, currency, fee, restore }: { listingId: string; currency: string; fee?: Fee; restore: boolean }) {
  const percent = fee?.calculation === 'percentage' ? String((fee.percentageBasisPoints || 0) / 100) : '';
  return <GuardedForm draftKey={fee ? `listing-${listingId}-fee-${fee.id}` : `listing-${listingId}-fee-new`} restoreDraft={restore} action={fee ? updateListingFeeAction : addListingFeeAction} className="grid gap-4 sm:grid-cols-6">
    <input type="hidden" name="listingId" value={listingId} />
    {fee ? <input type="hidden" name="feeId" value={fee.id} /> : null}
    <Field label="Name" hint="Guests see this name in the price breakdown." className="sm:col-span-4"><TextInput required name="name" minLength={2} maxLength={80} defaultValue={fee?.name || ''} placeholder="Cleaning fee" /></Field>
    <Field label="Kind" className="sm:col-span-2"><Select required name="feeType" defaultValue={fee?.feeType || 'cleaning'}>{feeTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
    <Field label="Charged" className="sm:col-span-6"><Select required name="calculation" defaultValue={fee?.calculation || 'fixed'}>{calculations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
    <Field label="Amount" optional hint="For a fee charged per stay, per night or per guest." className="sm:col-span-3"><MoneyInput name="amountCents" currencyCode={currency} defaultCents={fee && fee.calculation !== 'percentage' ? fee.amountCents ?? undefined : undefined} /></Field>
    <Field label="Percent" optional hint="Only for a fee charged as a percent." className="sm:col-span-3"><TextInput name="percent" type="number" min={0} max={100} step={0.01} defaultValue={percent} /></Field>
    <Checkbox name="taxable" defaultChecked={fee ? Boolean(fee.taxable) : true} label="Taxed" hint="Taxes below are worked out on this fee too." className="sm:col-span-3" />
    <Checkbox name="required" defaultChecked={fee ? Boolean(fee.required) : true} label="Always charged" hint="Pet fees are charged only when pets come." className="sm:col-span-3" />
    <Checkbox name="isActive" defaultChecked={fee ? Boolean(fee.isActive) : true} label="Active" hint="Only active fees are added to prices." className="sm:col-span-6" />
    <div className="sm:col-span-6"><SubmitButton size="sm" variant={fee ? 'outline' : 'default'} pendingLabel={'Saving\u2026'}>{fee ? 'Save fee' : 'Add fee'}</SubmitButton></div>
  </GuardedForm>;
}

function TaxFields({ listingId, tax, restore }: { listingId: string; tax?: Tax; restore: boolean }) {
  return <GuardedForm draftKey={tax ? `listing-${listingId}-tax-${tax.id}` : `listing-${listingId}-tax-new`} restoreDraft={restore} action={tax ? updateListingTaxAction : addListingTaxAction} className="grid gap-4 sm:grid-cols-6">
    <input type="hidden" name="listingId" value={listingId} />
    {tax ? <input type="hidden" name="taxId" value={tax.id} /> : null}
    <Field label="Name" hint="Guests see this name in the price breakdown." className="sm:col-span-4"><TextInput required name="name" minLength={2} maxLength={80} defaultValue={tax?.name || ''} placeholder="Occupancy tax" /></Field>
    <Field label="Rate" hint="Percent." className="sm:col-span-2"><TextInput required name="ratePercent" type="number" min={0} max={100} step={0.01} defaultValue={tax ? String(tax.rateBasisPoints / 100) : ''} /></Field>
    <Field label="Where it applies" optional className="sm:col-span-3"><TextInput name="jurisdiction" maxLength={120} defaultValue={tax?.jurisdiction || ''} placeholder="Columbia County, NY" /></Field>
    <Field label="Registration number" optional className="sm:col-span-3"><TextInput name="registrationNumber" maxLength={80} defaultValue={tax?.registrationNumber || ''} /></Field>
    <Checkbox name="isInclusive" defaultChecked={Boolean(tax?.isInclusive)} label="Already in the price" hint="The total stays the same and the tax is shown as part of it." className="sm:col-span-6" />
    <Checkbox name="isActive" defaultChecked={tax ? Boolean(tax.isActive) : true} label="Active" hint="Only active taxes are added to prices." className="sm:col-span-6" />
    <div className="sm:col-span-6"><SubmitButton size="sm" variant={tax ? 'outline' : 'default'} pendingLabel={'Saving\u2026'}>{tax ? 'Save tax' : 'Add tax'}</SubmitButton></div>
  </GuardedForm>;
}

/** Fees and taxes of one listing, edited where the listing is edited. */
export function ListingCharges({ listingId, currency, fees, feesCount, taxes, taxesCount, restore }: { listingId: string; currency: string; fees: Fee[]; feesCount: number; taxes: Tax[]; taxesCount: number; restore: boolean }) {
  return <>
    <Section id="listing-fees" title="Fees" icon={ReceiptText} count={feesCount} description="Added to the price of every stay at this listing.">
      <div className="grid gap-3">
        {fees.map((fee) => <Disclosure key={fee.id} summary={fee.name} description={feeLabel(fee, currency)} trailing={activeBadge(fee.isActive)}>
          <FeeFields listingId={listingId} currency={currency} fee={fee} restore={restore} />
        </Disclosure>)}
        {feesCount > fees.length ? <p className="text-xs text-muted-foreground">Showing the first {fees.length} of {feesCount} fees.</p> : null}
        <Disclosure summary="Add a fee" description="For example a cleaning fee or a pet fee." defaultOpen={!fees.length}>
          <FeeFields listingId={listingId} currency={currency} restore={restore} />
        </Disclosure>
      </div>
    </Section>
    <Section id="listing-taxes" title="Taxes" icon={Landmark} count={taxesCount} description="Worked out on the nightly total and on taxed fees.">
      <div className="grid gap-3">
        {taxes.map((tax) => <Disclosure key={tax.id} summary={tax.name} description={`${tax.rateBasisPoints / 100}%${tax.jurisdiction ? ` \u00b7 ${tax.jurisdiction}` : ''}${tax.isInclusive ? ' \u00b7 already in the price' : ''}`} trailing={activeBadge(tax.isActive)}>
          <TaxFields listingId={listingId} tax={tax} restore={restore} />
        </Disclosure>)}
        {taxesCount > taxes.length ? <p className="text-xs text-muted-foreground">Showing the first {taxes.length} of {taxesCount} taxes.</p> : null}
        <Disclosure summary="Add a tax" description="For example a local occupancy tax." defaultOpen={!taxes.length}>
          <TaxFields listingId={listingId} restore={restore} />
        </Disclosure>
      </div>
    </Section>
  </>;
}
