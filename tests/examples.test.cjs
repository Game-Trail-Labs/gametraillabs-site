const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {search,plan,tasks,report} = require('../examples.js');

test('handbook cites a single topic and holds unknown or mixed questions', () => {
  assert.match(search('Who approves rush shipping?').source,/Dispatch/);
  assert.match(search('opened items').answer,/30 days/);
  assert.match(search('warranty').excerpt,/one year/);
  for (const q of ['','payroll','returns and shipping']) assert.equal(search(q),null);
});

test('order approvals never reserve more than is available', () => {
  for (let i=1; i<=20; i++) {
    const {austin,dallas,amount,short}=plan(i);
    assert.equal(austin+dallas+short,i);
    assert.equal(short,Math.max(0,i-14));
    assert.equal(amount,i*80);
    assert.ok(austin<=8 && dallas<=6);
  }
  assert.throws(()=>plan(-1));
  assert.throws(()=>plan(1.5));
});

test('employee access and equipment follow role and location', () => {
  assert.match(tasks('finance','remote')[3],/billing/);
  assert.match(tasks('sales','office')[1],/desk/);
  assert.match(tasks('design','remote')[1],/Ship/);
});

test('dashboard reconciles every channel and preserves negative trends', () => {
  assert.equal(report('all').total,['online','retail','wholesale'].reduce((n,key)=>n+report(key).total,0));
  assert.equal(report('retail').change,-3100);
  assert.deepEqual(report('all').values,[40000,45200,47700]);
});

test('all six demo controls have unique panels and working anchors', () => {
  const page=readFileSync(join(__dirname,'..','index.html'),'utf8');
  const links=[...page.matchAll(/<a href="#(\w+)"[^>]*aria-controls="([\w-]+)"/g)];
  for (const i of [1,2]) {
    assert.equal(new Set(links.map(m=>m[i])).size,6);
    for(const m of links) assert.ok(page.includes('id="'+m[i]+'"'));
  }
});
