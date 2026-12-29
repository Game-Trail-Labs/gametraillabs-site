const test = require('node:test');
const assert = require('node:assert/strict');
const {samples,analyze} = require('../leads.js');

test('classifies all samples and uses only supplied lead details', () => {
  const [tv,clean,lawn] = samples.map(s=>analyze(s.text));
  assert.deepEqual([tv.service,clean.service,lawn.service],samples.map(s=>s.label));
  assert.deepEqual([tv.name,tv.contact,tv.when],['Maya Chen','(210) 555-0142','Friday afternoon']);
  assert.ok(tv.canApprove);
  assert.match(tv.draft,/Hi Maya,.*Friday afternoon.*photo/);
  assert.deepEqual([clean.name,clean.contact,clean.when],['Jordan Lee','jordan@example.com','next week']);
  assert.match(clean.draft,/bathrooms/);
  assert.equal(lawn.contact,'');
  assert.equal(lawn.canApprove,false);
  assert.equal(analyze(samples[2].text+' Call me at 512-555-0136').canApprove,true);
});

test('updates draft after edits without making appointments or prices', () => {
  const changed = analyze(samples[0].text.replace('Friday afternoon',''));
  assert.equal(changed.when,'');
  assert.match(changed.draft,/What day/);
  const custom = analyze('Hi, I am Ann-Marie Reed. Fix a broken pipe next Friday at 2pm for $50? ann@example.org');
  assert.equal(custom.service,'Plumbing');
  assert.equal(custom.when,'next Friday at 2pm');
  assert.match(custom.draft,/Hi Ann-Marie,/);
  assert.doesNotMatch(custom.draft,/\$|booked|confirmed/);
  assert.match(analyze(samples[0].text+' I already own a mount.').draft,/model of your mount/);
});

test('holds unrecognized services, multiple jobs, opt-outs and ambiguous contacts', () => {
  for (const s of ['','What do you charge?', 'I need a locksmith.', 'Mount a TV and mow the lawn.',
    'Do not contact me about cleaning.', 'Cancel my lawn mowing.', 'Unsubscribe from cleaning.']) {
    const output = analyze(s+' test@example.com');
    assert.equal(output.canApprove,false,s);
    assert.equal(output.draft,'');
  }
  assert.equal(analyze('   ').canApprove,false);
  assert.equal(analyze(samples[0].text+' maya@example.com').canApprove,false);
  assert.equal(analyze(samples[1].text.replace('jordan@example.com','')).canApprove,false);
});

test('never treats contact tokens as intent or conflicting dates as confirmed', () => {
  assert.equal(analyze('lawn@cleaning.example').service,'');
  const output = analyze('Please clean the house Monday or Friday. 512-555-0123');
  assert.equal(output.when,'');
  assert.match(output.draft,/What day/);
  assert.equal(analyze('Lawn mowing any day except Thursday.').when,'');
});
