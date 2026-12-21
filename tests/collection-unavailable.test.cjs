// node --test tests/collection-unavailable.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const ts = require('typescript');
const missing = new Error('not found');
function load(file, modules = {}) {
  const fileName = `features/storefront/${file}`;
  const { outputText, diagnostics } = ts.transpileModule(require('node:fs').readFileSync(fileName, 'utf8'), {
    fileName, reportDiagnostics: true,
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  assert.deepEqual(diagnostics.map(d => d.code), []);
  const out = {};
  Function('exports', 'require', outputText)(out, key => modules[key] || {});
  return out;
}
const navigation = load('lib/navigation.ts');
async function render({ indexError, pageError, slug = 'lake', total = 0, query = {} } = {}) {
  const { CollectionsPage } = load('screens/collections/CollectionsPage.tsx', {
    'react/jsx-runtime': require('react/jsx-runtime'), 'next/link': { default: 'client-link' },
    'next/navigation': { notFound() { throw missing; } }, '../../lib/navigation': navigation,
    '../../lib/data/storefront-locale': { getStorefrontLocale: async () => 'en' },
    '../../lib/data/stays': {
      collectionCovers: async () => ({ collections: indexError ? [] : [{ slug: 'lake', name: 'Lake', count: 5 }], error: indexError }),
      searchPublicStays: async () => ({ results: [], totalCount: total, error: pageError }),
    },
  });
  const tree = await CollectionsPage({ params: Promise.resolve({ slug }), searchParams: Promise.resolve(query) });
  const links = [];
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node?.props) return;
    if (node.props.href) links.push(node);
    visit(node.props.children);
  }
  visit(tree);
  return { text: JSON.stringify(tree), retry: links.find(n => n.props.children === 'Try again') };
}
test('a failed member read is not a confirmed zero count', async () => {
  const { text } = await render({ pageError: 'Temporarily unavailable' });
  assert.doesNotMatch(text, /0 homes|No published homes/);
  assert.match(text, /Temporarily unavailable/);
});
test('index failure does not present an unverified member count', async () => {
  assert.doesNotMatch((await render({ indexError: 'Unavailable', total: 3 })).text, /3 homes/);
});
test('detail retry requests a fresh document for this category and offset', async () => {
  const { retry } = await render({ slug: 'sea & sun', pageError: 'Unavailable', query: { offset: '48', adults: '2', token: 'private' } });
  assert.equal(retry.type, 'a');
  assert.equal(retry.props.href, '/collections/sea%20%26%20sun?adults=2&offset=48');
});
test('index retry requests a fresh document and retains public filters only', async () => {
  const { retry } = await render({ slug: '', indexError: 'Unavailable', query: { destination: 'A&B', offset: '24', token: 'private' } });
  assert.equal(retry.type, 'a');
  assert.equal(retry.props.href, '/collections?destination=A%26B');
});
test('successful empty read retains the empty state', async () => {
  const { text, retry } = await render();
  assert.match(text, /0 homes/);
  assert.match(text, /No published homes/);
  assert.equal(retry, undefined);
});
test('verified missing collection still returns not found', async () => {
  await assert.rejects(render({ slug: 'removed' }), error => error === missing);
});
