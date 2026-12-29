// Run with node --test tests/pricing.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const {samples,analyze} = require('../pricing.js');
const line = s => analyze('WM-42 ' + s)[0];

test('selects only routine changes in each sample', () => {
  assert.deepEqual(samples.map(s => analyze(s).filter(r => r.eligible && !r.flagged).map(r => r.sku)),
    [['WM-42','CB-10'],['PL-08','WM-42'],['WM-42']]);
  assert.deepEqual(analyze(samples[0]).map(r => r.next),[6400,1650,10400,3200]);
  assert.equal(analyze(samples[0].replace('$104','$84'))[2].flagged,false);
  assert.equal(analyze(samples[0].replace('HX-99','PL-08'))[3].flagged,true);
});

test('same result with reversed prices and plain entries', () => {
  for (const text of ['was $60, now $64.05', 'is $64.05, was $60', 'goes from $60 to $64.05', '$64.05']) {
    assert.equal(line(text).next,6405);
    assert.equal(line(text).eligible,true);
  }
  assert.equal(line('now $63, previously $55').reason,'Old price mismatch');
});

test('10 percent threshold is inclusive in both directions', () => {
  for(const price of ['$54','$66']) assert.equal(line(price).flagged,true);
  for(const price of ['$54.01','$65.99']) assert.equal(line(price).flagged,false);
});

test('missing, ambiguous, unchanged and malformed prices stay out', () => {
  for (const text of ['was $59','is now $0','is $60','-$64','is $78.999','is $1,200','is $62 or $65',
    'is $65 and $66','is $64 per pack','not $64','is $64?','CB-10 now $64','price pending']) {
    assert.equal(line(text).eligible,false,text);
  }
  assert.equal(analyze('  \n').length,0);
  assert.ok(analyze('WM-42 $64\nwm-42 $62\nHX-99 $10\n$17').every(row => !row.eligible));
});
