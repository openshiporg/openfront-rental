import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Ban, CircleDollarSign, ClipboardCheck, Clock, Inbox, KeyRound, RefreshCcw, UserRoundCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Button } from '@/components/ui/button';
import { Callout, LinkRows, Section, StatTiles, StatusBadge } from './PlatformUI';
import type { getTodayOverview } from '../actions/today';
import { formatCurrencyTotals, formatDayRange, formatMoney, formatTimestamp, isMessageException, plural, sentence, sumByCurrency } from '../lib/operations';
import { platformDetailPath } from '../lib/routes';

const RESERVATIONS = '/dashboard/platform/reservations';
const stayPath = (id: string) => `${RESERVATIONS}/${encodeURIComponent(id)}`;
const queuePath = (view: string) => `${RESERVATIONS}?view=${view}`;
const DUE_TASKS = '/dashboard/platform/tasks?view=due_soon';

function stayRows(stays: any[]) {
  return stays.map((stay: any) => ({
    id: stay.id,
    href: stayPath(stay.id),
    title: [stay.guest?.name, stay.listing?.title].filter(Boolean).join(' · ') || 'Stay',
    meta: `${stay.confirmationCode}${stay.fixtureOrigin ? ' · Created by setup' : ''} · ${formatDayRange(stay.checkInDate, stay.checkOutDate)}`,
    trailing: <StatusBadge status={stay.status} />,
  }));
}

// A missing list or count cannot confirm an empty day. Keep any rows that did arrive.
function dayPreview(items: any[] | null | undefined, count: number | null | undefined) {
  const rows = items ?? [];
  const empty = items != null && rows.length === 0 && count === 0;
  const reliableCount = count != null && count >= rows.length && (count > 0 || empty);
  return { rows, empty, count: reliableCount ? count : undefined };
}

/** Footer for a bounded preview: says how much is shown and links to the full queue. */
function previewFooter(shown: number, total: number, href: string, noun: string): ReactNode {
  if (total <= shown) return undefined;
  return <span className="flex flex-wrap items-center gap-x-2">Showing {shown} of {plural(total, noun)}<Link href={href} className="font-medium text-foreground underline-offset-4 hover:underline">View all</Link></span>;
}

export const TODAY_PATH = '/dashboard/platform/today';

export function todayHeading(today: string) {
  return new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${today}T12:00:00Z`));
}

/** Today’s arrivals and departures, who is in house, and work waiting on someone. */
export function TodayOverview({ overview }: { overview: Awaited<ReturnType<typeof getTodayOverview>> }) {
  if (overview.kind === 'tasks') return <TaskDay overview={overview} />;
  const { data, error, links } = overview;

  if (!data) {
    return <Callout live tone="danger" title={error || 'Today’s overview couldn’t be loaded.'} action={<Button asChild size="sm" variant="outline"><Link href={TODAY_PATH}><RefreshCcw aria-hidden="true" />Try again</Link></Button>}>
      Your records are unchanged. Reservations, tasks, and payments are still available from the menu.
    </Callout>;
  }

  const arrivals = dayPreview(data.arrivals, data.arrivalsCount);
  const departures = dayPreview(data.departures, data.departuresCount);

  // Totals stay per currency; a total is shown only when every open refund was read.
  const refundTotals = sumByCurrency(data.refundAmounts || [], (refund: any) => refund.amountCents || 0, (refund: any) => refund.currencyCode);
  const refundValue = !data.refundTotalsComplete ? plural(data.refundsCount, 'open refund') : refundTotals.length > 1 ? `${refundTotals.length} currencies` : formatCurrencyTotals(refundTotals, 'None');
  const refundHint = !data.refundTotalsComplete ? 'too many to total here' : refundTotals.length > 1 ? formatCurrencyTotals(refundTotals) : plural(data.refundsCount, 'open refund');
  const awaitingReply = (data.conversations || []).filter((conversation: any) => isMessageException(conversation.messages?.[0]));
  const attention = [
    ...(data.refunds || []).map((refund: any) => ({
      id: `refund-${refund.id}`,
      href: refund.payment?.id && links.payments ? platformDetailPath('payment', refund.payment.id) : refund.reservation?.id ? stayPath(refund.reservation.id) : undefined,
      title: `Refund ${formatMoney(refund.amountCents, refund.currencyCode)} owed · ${refund.reservation?.guest?.name || refund.reservation?.confirmationCode || refund.refundNumber}`,
      meta: `${refund.refundNumber} · ${sentence(refund.status)}`,
    })),
    ...(data.unpaid || []).map((stay: any) => ({
      id: `unpaid-${stay.id}`,
      href: stayPath(stay.id),
      title: `${formatMoney(Math.max((stay.totalAmountCents || 0) - (stay.amountPaidCents || 0), 0), stay.currencyCode)} unpaid · ${stay.guest?.name || stay.confirmationCode}`,
      meta: `${stay.confirmationCode}${stay.fixtureOrigin ? ' · Created by setup' : ''} · ${formatDayRange(stay.checkInDate, stay.checkOutDate)}`,
    })),
    ...(data.tasks || []).map((task: any) => ({
      id: `task-${task.id}`,
      href: links.tasks ? DUE_TASKS : undefined,
      title: `${task.title} · ${task.property?.name || 'Property'}`,
      meta: <>{sentence(task.status)} · due {task.dueAt ? formatTimestamp(task.dueAt, task.property?.timezone) : 'soon'}{task.assignee?.name ? ` · ${task.assignee.name}` : ' · unassigned'}</>,
    })),
    ...awaitingReply.map((conversation: any) => ({
      id: `conversation-${conversation.id}`,
      href: links.inbox ? platformDetailPath('conversation', conversation.id) : undefined,
      title: `${conversation.guest?.name || 'Guest'} is waiting for a reply`,
      meta: conversation.subject || 'Conversation',
    })),
  ];
  const truncated = [
    links.payments && data.refundsCount > (data.refunds || []).length ? { label: `${(data.refunds || []).length} of ${plural(data.refundsCount, 'open refund')}`, href: '/dashboard/platform/payments?view=exceptions' } : null,
    data.unpaidCount > (data.unpaid || []).length ? { label: `${(data.unpaid || []).length} of ${plural(data.unpaidCount, 'unpaid stay')}`, href: queuePath('exceptions') } : null,
    links.tasks && data.tasksCount > (data.tasks || []).length ? { label: `${(data.tasks || []).length} of ${plural(data.tasksCount, 'task')} due`, href: DUE_TASKS } : null,
    links.inbox && !data.conversationsComplete ? { label: `replies from the latest ${(data.conversations || []).length} of ${plural(data.conversationsCount, 'open thread')}`, href: '/dashboard/platform/inbox' } : null,
  ].filter(Boolean) as Array<{ label: string; href: string }>;
  const attentionCount = data.refundsCount + data.unpaidCount + data.tasksCount + awaitingReply.length;

  return <div className="space-y-4">
    <StatTiles label="Today" items={[
      { label: 'Arrivals', value: arrivals.count ?? '—', icon: ArrowDownLeft, href: queuePath('arriving_today') },
      { label: 'Departures', value: departures.count ?? '—', icon: ArrowUpRight, href: queuePath('departing_today') },
      { label: 'In house', value: data.inHouseCount, icon: KeyRound, href: queuePath('in_stay') },
      { label: 'Requests', value: data.requestsCount, tone: data.requestsCount ? 'warning' : 'success', icon: UserRoundCheck, href: queuePath('pending') },
      { label: 'Refunds owed', value: refundValue, hint: refundHint, tone: data.refundsCount ? 'danger' : 'success', icon: CircleDollarSign, href: links.payments ? '/dashboard/platform/payments?view=exceptions' : undefined },
      { label: 'Awaiting reply', value: data.conversationsComplete ? awaitingReply.length : `${awaitingReply.length}+`, hint: data.conversationsComplete ? undefined : `in the latest ${(data.conversations || []).length} threads`, tone: awaitingReply.length ? 'warning' : 'success', icon: Inbox, href: links.inbox ? '/dashboard/platform/inbox' : undefined },
    ]} />
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Arriving today" icon={ArrowDownLeft} count={arrivals.count} footer={arrivals.count == null ? undefined : previewFooter(arrivals.rows.length, arrivals.count, queuePath('arriving_today'), 'arrival')} flush><LinkRows items={stayRows(arrivals.rows)} empty={arrivals.empty ? 'No arrivals today.' : 'Arrival preview unavailable.'} /></Section>
      <Section title="Departing today" icon={ArrowUpRight} count={departures.count} footer={departures.count == null ? undefined : previewFooter(departures.rows.length, departures.count, queuePath('departing_today'), 'departure')} flush><LinkRows items={stayRows(departures.rows)} empty={departures.empty ? 'No departures today.' : 'Departure preview unavailable.'} /></Section>
      <Section title="Requests to approve" icon={UserRoundCheck} count={data.requestsCount} footer={previewFooter(data.requests.length, data.requestsCount, queuePath('pending'), 'request')} flush><LinkRows items={stayRows(data.requests)} empty="No requests waiting." /></Section>
      <Section title="Needs attention" icon={ClipboardCheck} count={attentionCount} description={truncated.length ? `Preview: showing ${attention.length} of ${attentionCount}${data.conversationsComplete ? '' : '+'}` : undefined} footer={truncated.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{truncated.map((entry) => <Link key={entry.label} href={entry.href} className="font-medium text-foreground underline-offset-4 hover:underline">Showing {entry.label}</Link>)}</span> : undefined} flush><LinkRows items={attention} empty="Nothing needs attention." /></Section>
    </div>
    {data.inHouse.length ? <Section title="In house" icon={KeyRound} count={data.inHouseCount} footer={previewFooter(data.inHouse.length, data.inHouseCount, queuePath('in_stay'), 'stay')} flush><LinkRows items={stayRows(data.inHouse)} /></Section> : null}
  </div>;
}

const TASKS = '/dashboard/platform/tasks';

/** "3 days late", "5 hours late": how far past its due time a task is. */
function lateBy(dueAt: string, now: string) {
  const hours = Math.max(0, Math.floor((Date.parse(now) - Date.parse(dueAt)) / 3_600_000));
  if (hours < 1) return 'Under an hour late';
  if (hours < 48) return `${plural(hours, 'hour')} late`;
  return `${plural(Math.floor(hours / 24), 'day')} late`;
}

function taskRows(tasks: any[], href: string, now?: string) {
  return tasks.map((task: any) => ({
    id: task.id,
    href,
    title: `${task.title} · ${task.property?.name || 'Property'}`,
    // The assignee shows when this role can read teammates; an unreadable one is not called unassigned.
    meta: <>{task.dueAt && now ? <>{lateBy(task.dueAt, now)} · due {formatTimestamp(task.dueAt, task.property?.timezone)}</> : task.dueAt ? <>Due {formatTimestamp(task.dueAt, task.property?.timezone)}</> : 'No due time'}{task.assignee?.name ? ` · ${task.assignee.name}` : task.status === 'queued' ? ' · Unassigned' : ''}</>,
    trailing: <StatusBadge status={task.status} />,
  }));
}

/** Today for housekeeping and other roles that work the homes: what's late, due, underway and stuck. */
function TaskDay({ overview }: { overview: Extract<Awaited<ReturnType<typeof getTodayOverview>>, { kind: 'tasks' }> }) {
  const { data, error } = overview;
  if (!data) {
    return <Callout live tone="danger" title={error || 'Today’s work couldn’t be loaded.'} action={<Button asChild size="sm" variant="outline"><Link href={TODAY_PATH}><RefreshCcw aria-hidden="true" />Try again</Link></Button>}>
      Your tasks are unchanged and still open from Tasks in the menu.
    </Callout>;
  }
  const due = dayPreview(data.due, data.dueCount);
  const underway = dayPreview(data.inProgress, data.inProgressCount);
  return <div className="space-y-4">
    <StatTiles label="Today" items={[
      { label: 'Due in 24h', value: due.count ?? '—', tone: due.empty ? 'success' : 'warning', icon: Clock, href: `${TASKS}?view=due_soon` },
      { label: 'Late', value: data.lateCount, tone: data.lateCount ? 'danger' : 'success', icon: AlertTriangle, href: `${TASKS}?view=overdue` },
      { label: 'In progress', value: underway.count ?? '—', icon: ClipboardCheck, href: TASKS },
      { label: 'Blocked', value: data.blockedCount, tone: data.blockedCount ? 'warning' : 'success', icon: Ban, href: `${TASKS}?view=blocked` },
    ]} />
    {data.late.length ? <Section title="Late" icon={AlertTriangle} count={data.lateCount} footer={previewFooter(data.late.length, data.lateCount, `${TASKS}?view=overdue`, 'task')} flush><LinkRows items={taskRows(data.late, `${TASKS}?view=overdue`, data.now)} /></Section> : null}
    <div className="grid gap-4 lg:grid-cols-2">
      <Section title="Due in the next 24 hours" icon={Clock} count={due.count} footer={due.count == null ? undefined : previewFooter(due.rows.length, due.count, `${TASKS}?view=due_soon`, 'task')} flush><LinkRows items={taskRows(due.rows, `${TASKS}?view=due_soon`)} empty={due.empty ? 'Nothing due in the next 24 hours.' : 'Due task preview unavailable.'} /></Section>
      <Section title="In progress" icon={ClipboardCheck} count={underway.count} footer={underway.count == null ? undefined : previewFooter(underway.rows.length, underway.count, TASKS, 'task')} flush><LinkRows items={taskRows(underway.rows, TASKS)} empty={underway.empty ? 'Nothing is underway.' : 'In-progress task preview unavailable.'} /></Section>
    </div>
    {data.blocked.length ? <Section title="Blocked" icon={Ban} count={data.blockedCount} footer={previewFooter(data.blocked.length, data.blockedCount, `${TASKS}?view=blocked`, 'task')} flush><LinkRows items={taskRows(data.blocked, `${TASKS}?view=blocked`)} /></Section> : null}
  </div>;
}
