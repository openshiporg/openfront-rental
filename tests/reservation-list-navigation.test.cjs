const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const test = require('node:test');
const OPERATIONS = 'features/platform/operations/components/';
/** Any named component stands in as a plain tag. */
const tags = new Proxy({}, { get: (_, name) => (name === '__esModule' ? undefined : name) });

function loader(ports) {
  const cache = new Map();
  const load = (relative) => {
    const file = ['', '.ts', '.tsx'].map((extension) => path.join(root, relative) + extension).find((name) => fs.existsSync(name) && fs.statSync(name).isFile());
    assert.ok(file, `Missing ${relative}`);
    if (cache.has(file)) return cache.get(file);
    const { outputText } = ts.transpileModule(fs.readFileSync(file, 'utf8'), { fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } });
    const exports = {};
    cache.set(file, exports);
    Function('exports', 'require', outputText)(exports, (id) => {
      const local = id.startsWith('@/') ? id.slice(2) : id.startsWith('.') ? path.relative(root, path.resolve(path.dirname(file), id)) : null;
      const key = local ? local.split(path.sep).join('/') : id;
      if (Object.hasOwn(ports, key)) return ports[key];
      if (local) return load(local);
      assert.ok(['react', 'react/jsx-runtime', 'clsx', 'tailwind-merge'].includes(id), `Unexpected import ${id}`);
      return require(id);
    });
    return exports;
  };
  return load;
}
// Real route, list, table, links and date helpers. No transport or write actions.
const R = 'features/platform/reservations/';
const O = 'features/platform/operations/lib/';
const route = 'app/dashboard/(admin)/platform/reservations/page';
const link = { __esModule: true, default: ({ scroll, ...props }) => require('react').createElement('a', props) };
const find = (node, type) => Array.isArray(node) ? node.map(child => find(child, type)).find(Boolean)
  : !node?.props ? null : node.type === type ? node.props : find(node.props.children, type);
const pathName = '/dashboard/platform/reservations';
const filters = { view: 'confirmed', source: 'direct', q: 'cabin + & #雪', range: 'history', page: '3' };
const extra = { guest: 'g-test', listing: 'l-test', property: 'p-test' };
function expectList(href, expected) {
  const url = new URL(href, 'https://fixture.invalid');
  assert.equal(url.origin + url.pathname + url.hash, 'https://fixture.invalid' + pathName);
  assert.deepEqual([...url.searchParams].sort(), Object.entries(expected).sort());
}
async function screen(params, state = 'rows') {
  const count = state === 'rows' ? 51 : 0;
  const failed = state === 'failed';
  const calls = [];
  const load = loader({
    'lucide-react': new Proxy({}, { get: () => () => null }), 'next/link': link, 'next/form': { __esModule: true, default: 'form' },
    'components/ui/button': { Button: ({ children }) => children }, 'components/ui/input': { Input: 'input' },
    'features/dashboard/components/PageBreadcrumbs': tags, 'features/dashboard/components/ViewerTime': tags,
    [OPERATIONS + 'StayChecks']: { StayChecks: () => null }, [OPERATIONS + 'SubmitButton']: tags,
    [O + 'propertyDates']: { propertyToday: () => '2026-12-28' },
    [O + 'operationalProperty']: { operationalTimeZone: () => 'UTC' },
    'features/platform/lib/capabilities': { getPlatformCapabilities: async () => ({ known: true, canManageReservations: false, canReadGuests: false }) },
    [R + 'actions/reservations']: { getReservationWorkspace: async (input) => {
      calls.push(input);
      return {
        reservations: count ? [{ id: 'stay1', confirmationCode: 'TEST1', checkInDate: '2027-01-01', checkOutDate: '2027-01-02', status: 'confirmed', currencyCode: 'USD', totalAmountCents: 100 }] : [],
        counts: failed ? null : { tabs: {}, total: count, queried: count },
        pagination: { total: count, page: count ? 3 : 1, pageCount: count ? 3 : 1, start: 51, end: 51 },
        sources: failed ? [] : [{ id: 'direct', count }, { id: 'operator', count: 2 }],
        outstanding: null, error: failed ? 'offline' : null,
      };
    } },
  });
  const page = await load(route).default({ searchParams: Promise.resolve(params) });
  assert.equal(calls.length, 1);
  const { ListSection } = load(OPERATIONS + 'ListSection');
  const { EmptyState } = load(OPERATIONS + 'PlatformUI');
  const body = find(page, ListSection);
  const empty = find(body ? ListSection(body) : page, EmptyState);
  return { asked: calls[0], section: body && ListSection(body), chip: body?.filters?.props.hrefFor,
    title: empty?.title, action: empty && find(empty.action, link.default)?.href, failure: empty?.action };
}

test('source switch preserves history, queue and search, resetting page only', async () => {
  const { chip } = await screen(filters);
  const { page, source, ...rest } = filters;
  expectList(chip('operator'), { ...rest, source: 'operator' });
  expectList(chip('all'), rest);
});
test('failed Refresh retries requested filters and page, not the empty fallback page', async () => {
  const failed = await screen({ ...filters, ...extra, notice: 'old', error: 'old', redirect: 'ignored' }, 'failed');
  assert.equal(failed.title, 'Reservations couldn’t be loaded');
  expectList(failed.action, { ...filters, ...extra });
  const retry = await screen(Object.fromEntries(new URL(failed.action, 'https://fixture.invalid').searchParams));
  assert.deepEqual(retry.asked, failed.asked);
  expectList((await screen({ page: '9'.repeat(40) }, 'failed')).action, { page: '100000' });
});
test('relation-only history and literal all values survive; no unsolicited range', async () => {
  const { chip } = await screen({ ...extra, q: 'all', listing: 'all' });
  expectList(chip('direct'), { ...extra, listing: 'all', q: 'all', source: 'direct' });
  expectList((await screen({ queue: 'pending', page: '1', q: ' all ' }, 'failed')).action, { view: 'pending', q: 'all' });
});
test('defaults, invalid choices, filtered empty and unavailable remain distinct', async () => {
  const bad = { source: 'unknown', view: 'unknown', page: '-2', range: 'future', notice: 'old' };
  assert.equal((await screen(bad, 'failed')).action, pathName);

  assert.equal((await screen({}, 'empty')).title, 'No reservations yet');
  const filtered = await screen(filters, 'empty');
  assert.equal(filtered.title, 'No reservations match');
  assert.equal(filtered.action, pathName);
  expectList((await screen({})).chip('all'), {});
});
