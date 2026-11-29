import { CalendarDays } from 'lucide-react';

import { Checkbox, Disclosure, Field, TextInput } from '@/features/platform/operations/components/FormControls';
import { GuardedForm } from '@/features/platform/operations/components/GuardedForm';
import { MoneyInput } from '@/features/platform/operations/components/MoneyInput';
import { Section, StatusBadge } from '@/features/platform/operations/components/PlatformUI';
import { SubmitButton } from '@/features/platform/operations/components/SubmitButton';
import { formatDayRange, formatMoney } from '@/features/platform/operations/lib/operations';
import { addSeasonalRateAction, updateSeasonalRateAction } from '../actions/catalogWorkspaces';

type Season = {
  id: string; name: string; startDate: string; endDate: string;
  nightlyRateCents?: number | null; adjustmentBasisPoints?: number | null; minimumStay?: number | null; priority?: number | null; isActive?: boolean | null;
};

function priceLabel(season: Season, currency: string) {
  if (season.nightlyRateCents) return `${formatMoney(season.nightlyRateCents, currency)} a night`;
  const percent = (season.adjustmentBasisPoints || 0) / 100;
  return percent ? `${percent > 0 ? '+' : ''}${percent}% on the base rate` : 'Base rate';
}

function SeasonFields({ planId, currency, season, restore }: { planId: string; currency: string; season?: Season; restore: boolean }) {
  // A season is priced one way: its own nightly rate, or a percent on the plan's base rate.
  const percent = season && !season.nightlyRateCents ? String((season.adjustmentBasisPoints || 0) / 100) : '';
  return <GuardedForm draftKey={season ? `rate-plan-${planId}-season-${season.id}` : `rate-plan-${planId}-season-new`} restoreDraft={restore} action={season ? updateSeasonalRateAction : addSeasonalRateAction} className="grid gap-4 sm:grid-cols-6">
    <input type="hidden" name="ratePlanId" value={planId} />
    {season ? <input type="hidden" name="seasonId" value={season.id} /> : null}
    <Field label="Name" className="sm:col-span-6"><TextInput required name="name" minLength={2} maxLength={80} defaultValue={season?.name || ''} placeholder="Summer" /></Field>
    <Field label="First night" className="sm:col-span-3"><TextInput required type="date" name="startDate" defaultValue={season?.startDate || ''} /></Field>
    <Field label="Ends" hint="The first night back on the normal rate." className="sm:col-span-3"><TextInput required type="date" name="endDate" defaultValue={season?.endDate || ''} /></Field>
    <Field label="Nightly rate" optional hint="The price of each night in this season." className="sm:col-span-3"><MoneyInput name="nightlyRateCents" currencyCode={currency} defaultCents={season?.nightlyRateCents || undefined} suffix="per night" /></Field>
    <Field label="Or a percent change" optional hint="On the base rate: 20 adds 20%, -10 takes 10% off. Fill in this or the nightly rate." className="sm:col-span-3"><TextInput name="percentChange" type="number" min={-100} max={1000} step={0.01} defaultValue={percent} /></Field>
    <Field label="Minimum stay" optional hint="Nights. Blank uses the plan minimum." className="sm:col-span-3"><TextInput name="minimumStay" type="number" min={1} max={365} step={1} defaultValue={season?.minimumStay ?? ''} /></Field>
    <Field label="Priority" optional hint="When seasons overlap, the higher number wins." className="sm:col-span-3"><TextInput name="priority" type="number" min={0} max={1000} step={1} defaultValue={season?.priority ?? 0} /></Field>
    <Checkbox name="isActive" defaultChecked={season ? Boolean(season.isActive) : true} label="Active" hint="Only active seasons change prices." className="sm:col-span-6" />
    <div className="sm:col-span-6"><SubmitButton size="sm" variant={season ? 'outline' : 'default'} pendingLabel={'Saving\u2026'}>{season ? 'Save season' : 'Add season'}</SubmitButton></div>
  </GuardedForm>;
}

/** Seasons of one rate plan, edited where the plan is edited. */
export function RatePlanSeasons({ planId, currency, seasons, total, restore }: { planId: string; currency: string; seasons: Season[]; total: number; restore: boolean }) {
  return <Section id="rate-plan-seasons" title="Seasons" icon={CalendarDays} count={total} description="Date ranges with their own price. Outside a season the base nightly rate applies.">
    <div className="grid gap-3">
      {seasons.map((season) => <Disclosure
        key={season.id}
        summary={season.name}
        description={`${formatDayRange(season.startDate, season.endDate)} \u00b7 ${priceLabel(season, currency)}`}
        trailing={<StatusBadge tone={season.isActive ? 'success' : 'neutral'} label={season.isActive ? 'Active' : 'Inactive'} />}
      >
        <SeasonFields planId={planId} currency={currency} season={season} restore={restore} />
      </Disclosure>)}
      {total > seasons.length ? <p className="text-xs text-muted-foreground">Showing the first {seasons.length} of {total} seasons, by start date.</p> : null}
      <Disclosure summary="Add a season" description="For example a summer rate or a holiday week." defaultOpen={!seasons.length}>
        <SeasonFields planId={planId} currency={currency} restore={restore} />
      </Disclosure>
    </div>
  </Section>;
}
