const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
const read = path => readFileSync(join(root, path), 'utf8');
const pages = ['index.html','products.html'];
for (const page of pages) {
  test(page + ' has a unique heading, distinct IDs, and working local targets', () => {
    const source = read(page);
    const ids = [...source.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length,new Set(ids).size);
    assert.equal(source.match(/<h1\b/g).length,1);
    for (const [,target] of source.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https:|mailto:)/.test(target)) continue;
      const [resource,id] = target.split('#');
      const file = resource.split('?')[0];
      if (file) assert.ok(existsSync(join(root,file)),target);
      if (id) assert.ok(read(file || page).includes('id="' + id + '"'),target);
    }
  });
}
test('retired agency page is absent from the site and legacy links', () => {
  assert.equal(existsSync(join(root,'agencies.html')),false);
  for (const page of [...pages,'studio.js']) {
    assert.doesNotMatch(read(page),/agencies\.html|For agencies|agency-report-example\.pdf/i);
  }
  assert.match(read('studio.js'),/location\.hash === '#revenue'.*location\.replace\('#savings'\)/);
});
test('general project pricing and navigation remain intact', () => {
  assert.doesNotMatch(read('index.html'),/\$750|\$5,000/);
  assert.match(read('index.html'),/<details id="fees">[\s\S]*?\$3,000 USD/);
  for (const page of pages) {
    const nav = read(page).match(/<nav\b[\s\S]*?<\/nav>/)[0];
    assert.doesNotMatch(nav,/Pricing|For agencies|Products|Interactive demos|#demo/);
    for (const title of ['Home','Services','Our work','How we work']) {
      assert.ok(nav.includes('>'+title+'<'));
    }
  }
});
