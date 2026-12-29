const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');
const root = join(__dirname, '..');
const read = path => readFileSync(join(root, path), 'utf8');
const pages = ['index.html','agencies.html','products.html'];
for (const page of pages) {
  test(page + ' has a unique heading, distinct IDs, and working local targets', () => {
    const source = read(page);
    const ids = [...source.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
    assert.equal(ids.length,new Set(ids).size);
    assert.equal(source.match(/<h1\b/g).length,1);
    for (const [,target] of source.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https:|mailto:)/.test(target)) continue;
      const [file,id] = target.split('#');
      if (file) assert.ok(existsSync(join(root,file)),target);
      if (id) assert.ok(read(file || page).includes('id="' + id + '"'),target);
    }
  });
}
test('agency offer includes an actual PDF and the price shown on the homepage', () => {
  assert.ok(read('agency-report-example.pdf').startsWith('%PDF-'));
  for(const page of pages.slice(0,2)) assert.match(read(page),/\$750/);
  assert.match(read('agencies.html'),/agency-report-example\.pdf/);
});
