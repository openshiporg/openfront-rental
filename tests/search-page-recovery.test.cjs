const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

function load(file, imports = {}) {
  const fileName = `features/storefront/${file}`;
  const { outputText, diagnostics } = ts.transpileModule(fs.readFileSync(fileName, 'utf8'), {
    fileName, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  });
  assert.equal(diagnostics.length, 0);
  const out = {};
  Function('exports', 'require', outputText)(out, name => {
    assert.ok(Object.hasOwn(imports, name), name);
    return imports[name];
  });
  return out;
}
const navigation = load('lib/navigation.ts');
const dates = load('lib/dates.ts');
const copy = load('lib/search-copy.ts', { './format': load('lib/format.ts', { '@/features/platform/operations/lib/currency-units': {} }) });
const filters = { collection: 'lake-homes', destination: 'Rock & Bay', bedrooms: '2', instantBook: 'false', adults: '3', children: '1', checkIn: '2032-03-02', checkOut: '2032-03-05' };

// A bookmarked page can outlive the matching inventory. Use the server's slice semantics.
async function render(offset, totalCount, error = null) {
  const requests = [];
  const { StaySearchPage } = load('screens/search/StaySearchPage.tsx', {
    'react/jsx-runtime': require('react/jsx-runtime'), 'lucide-react': { X: 'icon' }, 'next/link': { default: 'a' },
    '../../components/CompareResults': { CompareResults: 'results' }, '../../components/SearchForm': { SearchForm: 'search' },
    '../../components/StorefrontShell': { StorefrontShell: 'shell' }, '../../lib/navigation': navigation,
    '../../lib/dates': dates, '../../lib/search-copy': copy, '../../lib/data/storefront-locale': { getStorefrontLocale: async () => 'en-US' },
    '../../lib/data/stays': { searchPublicStays: async input => {
      requests.push(input);
      return { totalCount, results: Array(totalCount).fill(null).slice(input.offset, input.offset + input.limit), error };
    } },
  });
  const view = await StaySearchPage({ searchParams: Promise.resolve({ ...filters, offset: String(offset) }) });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].collectionSlug, filters.collection);
  const links = new Map(), text = [];
  function walk(node) {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node === 'string') text.push(node);
    if (!node?.props) return;
    if (node.type === 'a') links.set(node.props.children, node.props.href);
    walk(node.props.children);
  }
  walk(view);
  return { links, text: text.join(' ') };
}

for (const [total, last] of [[1, 0], [12, 0], [13, 12], [4992, 4980]]) {
  test(`stale collection page recovers to the last matching page (${total} matches)`, async () => {
    const { text, links } = await render(4992, total);
    assert.doesNotMatch(text, /No homes match|Try fewer filters/);
    assert.ok(!links.has('← Previous'), 'do not send shoppers to another stale page');
    assert.ok(links.has('First page'));
    assert.equal(links.has('Last page'), last > 0);
    const target = new URL(links.get(last ? 'Last page' : 'First page'), 'https://example.invalid');
    assert.equal(target.pathname, '/search');
    assert.equal(Number(target.searchParams.get('offset')), last);
    target.searchParams.delete('offset');
    assert.deepEqual(Object.fromEntries(target.searchParams), filters);
  });
}

test('zero matches have no pagination, even on an old offset', async () => {
  const { text, links } = await render(24, 0);
  assert.match(text, /No homes match/);
  assert.ok(!links.has('Last page') && !links.has('← Previous'));
});

test('valid middle pages still paginate and failures do not suggest a stale page', async () => {
  const { links } = await render(12, 25);
  assert.ok(links.has('← Previous') && links.has('Next →'));
  const failed = await render(24, 0, 'Search unavailable');
  assert.ok(failed.links.has('Try again'));
  assert.ok(!failed.links.has('Last page'));
});
