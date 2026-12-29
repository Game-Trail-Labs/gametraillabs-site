const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const read = file => readFileSync(join(__dirname, '..', file), 'utf8');
const home = read('index.html');
const script = read('studio.js');
const topics = [...home.matchAll(/<option>([^<]+)<\/option>/g)].map(m => m[1].replaceAll('&amp;', '&'));

test('each service has a distinct description, modal and inquiry option', () => {
  const cards = [...home.matchAll(/data-info="(\w+)"[^>]*>\s*<svg.*?<\/svg>\s*<strong>([^<]+)<\/strong>\s*<span>([^<]+)<\/span>/g)];
  assert.equal(cards.length, 6);
  for (const i of [1,2,3]) assert.equal(new Set(cards.map(c => c[i])).size, cards.length);
  for (const [,id,title] of cards) {
    assert.ok(script.includes('  ' + id + ': ['),id);
    assert.ok(topics.includes(title.replaceAll('&amp;', '&')),title);
  }
  assert.ok(home.includes('id="service-example"'));
  assert.ok(script.includes("select('#service-example')"));
});

test('open-ended inquiries and calls to action use valid topics', () => {
  assert.equal(topics[0],'Not sure yet');
  assert.ok(topics.includes('Other inquiry'));
  const links = [...home.matchAll(/data-topic="([^"]+)"/g)];
  const demos = [...script.matchAll(/select\('#topic'\).value = '([^']+)'/g)];
  assert.equal(demos.length,2);
  for (const [,value] of links.concat(demos)) {
    assert.ok(topics.includes(value.replaceAll('&amp;', '&')),value);
  }
});
