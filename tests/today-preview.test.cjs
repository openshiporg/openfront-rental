const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const test = require('node:test');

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
      assert.ok(['react', 'react/jsx-runtime', 'clsx', 'tailwind-merge', '@radix-ui/react-slot', 'class-variance-authority'].includes(id), `Unexpected import ${id}`);
      return require(id);
    });
    return exports;
  };
  return load;
}
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const blank = () => null;
let full, payload, queries;
const load = loader({
  'next/link': { __esModule: true, default: ({ scroll, ...props }) => React.createElement('a', props) },
  'lucide-react': new Proxy({}, { get: () => blank }),
  'features/dashboard/components/PageBreadcrumbs': { PageBreadcrumbs: blank },
  'features/dashboard/components/ViewerTime': { ViewerTime: blank },
  'features/dashboard/lib/keystoneClient': { keystoneClient: async query => {
    assert.match(query, /^\s*query /);
    queries.push(query.match(/query (\w+)/)[1]);
    if (query.includes('PlatformCapabilities')) {
      const role = { canReadProperties: true, canReadReservations: full };
      return { success: true, data: { authenticatedItem: { isActive: true, role } } };
    }
    if (!full) assert.doesNotMatch(query, /reservations|refunds|conversations/);
    return payload ? { success: true, data: payload } : { success: false, error: 'private diagnostic' };
  } },
});
const page = load('app/dashboard/(admin)/platform/today/page').default;
const taskOnly = field => field === 'due' || field === 'inProgress';
const cases = [
  ['inProgress', 'Nothing is underway.', 'In-progress task preview unavailable.', 'tasks'],
  ['arrivals', 'No arrivals today.', 'Arrival preview unavailable.', 'reservations?view=arriving_today'],
  ['departures', 'No departures today.', 'Departure preview unavailable.', 'reservations?view=departing_today'],
  ['due', 'Nothing due in the next 24 hours.', 'Due task preview unavailable.', 'tasks?view=due_soon'],
];
function rows(field, n) {
  return Array.from({ length: n }, (_, i) => taskOnly(field)
    ? { id: String(i), title: 'Turnover ' + i, status: field === 'due' ? 'assigned' : 'in_progress', dueAt: '2026-12-30T09:00:00Z' }
    : { id: 'stay' + i, confirmationCode: 'Hall ' + i, status: field === 'arrivals' ? 'confirmed' : 'in_stay', checkInDate: '2026-12-30', checkOutDate: '2027-01-01' });
}
async function desk(field, count, items, failed = false) {
  full = !taskOnly(field);
  queries = [];
  const keys = full ? ['arrivals', 'departures', 'inHouse', 'requests', 'unpaid', 'refunds', 'tasks', 'conversations'] : ['late', 'due', 'blocked', 'inProgress'];
  payload = {};
  for (const k of keys) { payload[k] = []; payload[k + 'Count'] = 0; }
  payload[field] = items;
  payload[field + 'Count'] = count;
  if (failed) payload = null;
  const node = await page();
  assert.deepEqual(queries, ['PlatformCapabilities', full ? 'TodayOverview' : 'TodayTasks']);
  return node;
}
const html = async (...args) => renderToStaticMarkup(await desk(...args));
for (const [field, empty, unavailable, target] of cases) {
  test(field + ': a count without rows is not an empty queue', async () => {
    const out = await html(field, 2, []);
    assert.ok(out.includes(unavailable));
    assert.ok(!out.includes(empty));
    assert.ok(out.includes('Showing 0 of 2'));
    assert.equal(out.split('href="/dashboard/platform/' + target + '"').length - 1, 2);
  });
  test(field + ': unavailable list cannot confirm zero', async () => {
    for (const items of [null, undefined]) {
      const out = await html(field, 0, items);
      assert.ok(out.includes(unavailable));
      assert.ok(!out.includes(empty));
    }
    for (const count of [null, undefined]) {
      const out = await html(field, count, []);
      assert.ok(out.includes(unavailable));
      assert.ok(out.includes('—'));
      assert.doesNotMatch(out, /Showing 0 of|NaN/);
    }
    const missing = await html(field, 2, null);
    assert.ok(missing.includes(unavailable) && missing.includes('View all'));
  });
  test(field + ': a preview cannot have fewer total records than visible rows', async () => {
    for (const [count, n] of [[1, 2], [2, 3], [1, 25], [24, 25]]) {
      const list = rows(field, n);
      // Reuse the unknown-count presentation; the list length is not a new total.
      const under = await html(field, count, list);
      assert.ok(under.includes('—'));
      assert.equal(under, await html(field, null, list));
      assert.equal((under.match(/<li>/g) || []).length, n);
      assert.ok(!under.includes(empty) && !under.includes(unavailable));
      assert.ok(under.includes('href="/dashboard/platform/' + target + '"'));
      const exact = await html(field, n, list);
      assert.ok(!exact.includes('—'));
      assert.ok(!exact.includes('View all'));
    }
  });
  test(field + ': returned rows take precedence over a contradictory zero', async () => {
    const out = await html(field, 0, rows(field, 1));
    assert.ok(out.includes('—'));
    assert.ok(!out.includes(empty) && !out.includes(unavailable));
    assert.equal((out.match(/<li>/g) || []).length, 1);
  });
  test(field + ': true zero, rows, capped preview and failed read stay distinct', async () => {
    const zero = await html(field, 0, []);
    assert.ok(zero.includes(empty));
    assert.ok(!zero.includes('—'));
    assert.ok(!zero.includes(unavailable));
    for (const [count, n] of [[1, 1], [2, 1], [26, 25]]) {
      const out = await html(field, count, rows(field, n));
      assert.ok(!out.includes(empty) && !out.includes(unavailable));
      assert.equal((out.match(/<li>/g) || []).length, n);
      assert.ok(!out.includes('—'));
      if (count > n) assert.ok(out.includes('Showing ' + n + ' of ' + count));
      if (taskOnly(field)) assert.doesNotMatch(out, /reservations|refunds|payments|Arriving today/);
    }
    const failed = await html(field, 0, [], true);
    assert.match(failed, /Try again/);
    assert.doesNotMatch(failed, /private diagnostic|View all/);
    assert.ok(!failed.includes(empty) && !failed.includes(unavailable));
  });
}
