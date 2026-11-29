import { FileCheck2 } from 'lucide-react';

import { Disclosure, Field, Select, TextArea, TextInput } from '@/features/platform/operations/components/FormControls';
import { GuardedForm } from '@/features/platform/operations/components/GuardedForm';
import { Section, StatusBadge } from '@/features/platform/operations/components/PlatformUI';
import { SubmitButton } from '@/features/platform/operations/components/SubmitButton';
import { addCancellationPolicyAction, updateCancellationPolicyAction } from '../actions/catalogWorkspaces';

type Rule = { hoursBeforeCheckIn: number; refundBasisPoints: number };
type Policy = { id: string; name: string; version: string; policyType?: string | null; summary?: string | null; fullTerms?: string | null; freeCancellationHours?: number | null; rules?: unknown; ratePlansCount?: number | null };

const policyTypes = [['flexible', 'Flexible'], ['moderate', 'Moderate'], ['firm', 'Firm'], ['strict', 'Strict'], ['non_refundable', 'Non-refundable'], ['custom', 'Custom']];

function rulesOf(policy?: Policy): Rule[] {
  if (!Array.isArray(policy?.rules)) return [];
  return (policy.rules as any[])
    .filter((rule) => Number.isSafeInteger(rule?.hoursBeforeCheckIn) && Number.isSafeInteger(rule?.refundBasisPoints))
    .map((rule) => ({ hoursBeforeCheckIn: rule.hoursBeforeCheckIn, refundBasisPoints: rule.refundBasisPoints }))
    .sort((a, b) => b.hoursBeforeCheckIn - a.hoursBeforeCheckIn);
}

function PolicyFields({ planId, policy, restore }: { planId: string; policy?: Policy; restore: boolean }) {
  const rules = rulesOf(policy);
  const rows = Math.min(20, Math.max(4, rules.length + 2));
  return <GuardedForm draftKey={policy ? `plan-${planId}-policy-${policy.id}` : `plan-${planId}-policy-new`} restoreDraft={restore} action={policy ? updateCancellationPolicyAction : addCancellationPolicyAction} className="grid gap-4 sm:grid-cols-6">
    <input type="hidden" name="planId" value={planId} />
    {policy ? <input type="hidden" name="policyId" value={policy.id} /> : null}
    <Field label="Name" className="sm:col-span-3"><TextInput required name="name" minLength={2} maxLength={100} defaultValue={policy?.name || ''} placeholder="Flexible" /></Field>
    <Field label="Version" hint="Change it when the terms change." className="sm:col-span-1"><TextInput required name="version" maxLength={40} defaultValue={policy?.version || '1'} /></Field>
    <Field label="Type" className="sm:col-span-2"><Select required name="policyType" defaultValue={policy?.policyType || 'moderate'}>{policyTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select></Field>
    <Field label="Summary" optional hint="Guests see this before they book." className="sm:col-span-6"><TextArea name="summary" rows={3} maxLength={1000} defaultValue={policy?.summary || ''} /></Field>
    <Field label="Full terms" optional hint="Shown in the stay agreement." className="sm:col-span-6"><TextArea name="fullTerms" rows={6} maxLength={3000} defaultValue={policy?.fullTerms || ''} /></Field>
    <Field label="Full refund after booking" optional hint="Hours after booking in which a guest can cancel for a full refund. Blank or 0 for none." className="sm:col-span-6"><TextInput name="freeCancellationHours" type="number" min={0} max={8760} step={1} defaultValue={policy ? String(policy.freeCancellationHours ?? '') : '24'} /></Field>
    <div className="sm:col-span-6">
      <p className="text-sm font-medium">Refund windows</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">A guest who cancels at least this many hours before check-in gets this percent of what they paid. Later than the last window, nothing is refunded. Leave every row blank and you review each cancellation yourself.</p>
    </div>
    {Array.from({ length: rows }, (_, index) => <div key={index} className="grid grid-cols-2 gap-3 sm:col-span-6">
      <Field label={`Window ${index + 1}: hours before check-in`} optional><TextInput name="ruleHours" type="number" min={0} max={8760} step={1} defaultValue={rules[index] ? String(rules[index].hoursBeforeCheckIn) : ''} /></Field>
      <Field label="Percent refunded" optional><TextInput name="rulePercent" type="number" min={0} max={100} step={0.01} defaultValue={rules[index] ? String(rules[index].refundBasisPoints / 100) : ''} /></Field>
    </div>)}
    <p className="text-xs leading-5 text-muted-foreground sm:col-span-6">Stays already booked keep the terms they were booked under.</p>
    <div className="sm:col-span-6"><SubmitButton size="sm" variant={policy ? 'outline' : 'default'} pendingLabel={'Saving\u2026'}>{policy ? 'Save policy' : 'Add policy'}</SubmitButton></div>
  </GuardedForm>;
}

/** The host's cancellation policies, edited next to the rate plan that uses one. */
export function RatePlanPolicies({ planId, policies, currentId, restore }: { planId: string; policies: Policy[]; currentId?: string | null; restore: boolean }) {
  return <Section id="cancellation-policies" title="Cancellation policies" icon={FileCheck2} count={policies.length} description="Choose one for this plan in the form above. Each policy can serve several rate plans.">
    <div className="grid gap-3">
      {policies.map((policy) => {
        const windows = rulesOf(policy).length;
        return <Disclosure key={policy.id} summary={policy.name} description={`v${policy.version} \u00b7 ${windows ? `${windows} refund ${windows === 1 ? 'window' : 'windows'}` : 'you review each cancellation'}`} trailing={policy.id === currentId ? <StatusBadge tone="success" label="On this plan" /> : undefined}>
          <PolicyFields planId={planId} policy={policy} restore={restore} />
        </Disclosure>;
      })}
      <Disclosure summary="Add a policy" description="Its name, what guests read, and the refund windows." defaultOpen={!policies.length}>
        <PolicyFields planId={planId} restore={restore} />
      </Disclosure>
    </div>
  </Section>;
}
