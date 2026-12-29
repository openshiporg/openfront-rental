const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');
const test = require('node:test');
const { renderToStaticMarkup } = require('react-dom/server');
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
const link = { __esModule: true, default: 'a' };
const find = (node, type) => Array.isArray(node) ? node.map(child => find(child, type)).find(Boolean)
  : !node?.props ? null : node.type === type ? node.props : find(node.props.children, type);
const cases = [
  ['2027-12-31', '2028-01-02', 'Dec 31, 2027 – Jan 2, 2028', '2 nights'],
  ['2028-02-29', '2028-03-01', 'Feb 29 – Mar 1, 2028', '1 night'],
  ['2026-12-31', '2027-01-02', 'Dec 31, 2026 – Jan 2, 2027', '2 nights'],
];
async function fixture(state = 'rows') {
  const rows = cases.map(([checkInDate, checkOutDate], i) => ({
    id: 'stay' + i, confirmationCode: 'CODE' + i, checkInDate, checkOutDate,
    status: i ? 'completed' : 'confirmed', currencyCode: 'USD', totalAmountCents: 100,
    listing: { title: 'A very long cabin name '.repeat(12) },
  }));
  const count = state === 'rows' ? rows.length : 0;
  const load = loader({
    'lucide-react': tags, 'next/link': link, 'next/form': { __esModule: true, default: 'form' },
    'components/ui/button': { Button: ({ children }) => children }, 'components/ui/input': tags,
    'features/dashboard/components/PageBreadcrumbs': tags, 'features/dashboard/components/ViewerTime': tags,
    [OPERATIONS + 'StayChecks']: { StayChecks: () => null }, [OPERATIONS + 'SubmitButton']: tags,
    [O + 'propertyDates']: { propertyToday: () => '2026-12-28' },
    [O + 'operationalProperty']: { operationalTimeZone: () => 'UTC' },
    'features/platform/lib/capabilities': { getPlatformCapabilities: async () => ({ known: true, canManageReservations: false, canReadGuests: false }) },
    [R + 'actions/reservations']: { getReservationWorkspace: async () => ({
      reservations: count ? rows : [], counts: state === 'down' ? null : { tabs: {}, total: count },
      pagination: { total: count, page: 1, pageCount: 1 }, sources: [], outstanding: null,
      error: state === 'down' ? 'offline' : null,
    }) },
  });
  const page = await load(route).default({ searchParams: Promise.resolve(state === 'empty' ? {} : { q: 'cabin', range: 'history' }) });
  const section = load(OPERATIONS + 'ListSection').ListSection;
  const body = find(page, section);
  const content = body ? section(body) : page;
  const table = find(content, load(OPERATIONS + 'DataTable').DataTable);
  return { table: table && load(OPERATIONS + 'DataTable').DataTable(table), empty: find(content, load(OPERATIONS + 'PlatformUI').EmptyState) };
}

test('the narrow date range wraps separately from the listing until Stay becomes visible', async () => {
  const { table } = await fixture();
  const html = renderToStaticMarkup(table);
  const rows = html.split('<tbody>')[1].split('</tbody>')[0].match(/<tr .*?<\/tr>/g);
  assert.equal(rows.length, cases.length);
  for (const [i, row] of rows.entries()) {
    const [, , range, nights] = cases[i];
    const cells = row.match(/<td .*?<\/td>/g);
    const primary = cells[1], stay = cells[2];
    assert.match(stay, /hidden @7xl:table-cell/);
    assert.ok(stay.includes(range));
    assert.equal(primary.split(range).length, 2, range);
    const line = primary.split('<span ').find(part => part.split('</span>')[0].endsWith('>' + range));
    assert.ok(line, 'standalone range');
    const style = line.split('>')[0];
    assert.deepEqual(style.match(/@[^ ]+:hidden/g), ['@7xl:hidden']);
    assert.match(style, /overflow-wrap:anywhere/);
    assert.doesNotMatch(style, /truncate|nowrap|sr-only|[" ]hidden/);
    assert.ok(primary.includes(nights));
    assert.ok(primary.includes('href="/dashboard/platform/reservations/stay' + i + '"'));
    assert.ok(!primary.includes('Guest pending'));
  }
});

test('no rows, no matches and unavailable are distinct; none render stay dates', async () => {
  for (const [state, title] of [['empty', 'No reservations yet'], ['filtered', 'No reservations match'], ['down', 'Reservations couldn’t be loaded']]) {
    const result = await fixture(state);
    assert.equal(result.empty.title, title);
    assert.ok(!result.table);
  }
});
