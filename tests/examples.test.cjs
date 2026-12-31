const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {policies,plan,tasks,report} = require('../examples.js');

test('the example dialog only offers preset scenarios and review controls', () => {
  const page = readFileSync(join(__dirname,'..','index.html'),'utf8');
  const demo = page.split('id="demo"')[1].split('</dialog>')[0];
  assert.doesNotMatch(demo,/<(?:input|textarea|form)\b|contenteditable|ask your own|edit the message/i);
  assert.match(page,/<textarea id="description"/);
  const questions = [...demo.matchAll(/data-policy="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(questions,Object.keys(policies));
  for (const key of questions) {
    const {answer,source,excerpt} = policies[key];
    assert.ok(answer && source && excerpt);
  }
  assert.match(policies.shipping.source,/Dispatch/);
  assert.match(policies.returns.answer,/30 days/);
  assert.match(policies.warranty.excerpt,/one year/);
  const documents = demo.split('id="documents"')[1].split('</div>')[0];
  assert.equal(documents.match(/<button /g).length,require('../pricing.js').samples.length);
  const orders = [...demo.matchAll(/data-units="(\d+)"/g)].map(m => plan(Number(m[1])));
  assert.ok(orders.some(o => !o.dallas) && orders.some(o => o.dallas && !o.short) && orders.some(o => o.short));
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

test('each task opens its own hidden example and old links remain available', () => {
  const page=readFileSync(join(__dirname,'..','index.html'),'utf8');
  const demo=page.split('<dialog id="demo"')[1].split('</dialog>')[0];
  assert.doesNotMatch(page,/class="switcher"|Explore a workflow/);
  assert.match(page,/id="task-demo".*aria-haspopup="dialog".*See it in action/);
  const taskLinks=Object.values(require('../savings.js').tasks).map(task=>task.demo.slice(1));
  assert.equal(new Set(taskLinks).size,6);
  const links=['demo',...taskLinks];
  assert.deepEqual([...demo.matchAll(/data-example="(\w+)" hidden/g)].map(m=>m[1]).sort(),links.sort());
  for(const id of links) assert.ok(page.includes('id="'+id+'"'));
  assert.match(demo,/id="dismiss-example"/);
  assert.ok(demo.includes('id="visit-times"'));
});
