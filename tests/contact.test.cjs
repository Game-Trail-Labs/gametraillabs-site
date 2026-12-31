const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const read = path => readFileSync(join(__dirname,'..',path),'utf8');
const shared = read('shared.js');
const action = 'https://example.workers.dev/contact/project';

for (const path of ['index.html','agencies.html']) {
  test(path + ' can post the message and reply address without opening a mail app', () => {
    const form = read(path).match(/<form [^>]*class="compose"[^>]*>[\s\S]*?<\/form>/)[0];
    const name = path==='index.html'?'project':'agency';
    const target = new URL(form.match(/action="([^"]+)"/)[1]);
    assert.equal(target.origin,'https://gtl-inquiries.buildedgeapp.workers.dev');
    assert.ok(form.includes('data-sitekey="0x4AAAAAAHKRlwIO_UEIIA3A"'));
    assert.doesNotMatch(form,/contact\.invalid|PENDING_PUBLIC_SITEKEY/);
    assert.equal(target.pathname,'/contact/'+name);
    assert.ok(form.includes('method="post"'));
    assert.ok(form.includes('data-action="'+name+'"'));
    assert.match(read(path),/mailto:inquiries@gametraillabs\.com/);
    assert.match(read(path),/challenges\.cloudflare\.com\/turnstile\/v0\/api\.js/);
    assert.doesNotMatch(read(path)+shared,/formsubmit|\/ajax|TURNSTILE_SECRET|CONTACT_TO|_subject/i);
    assert.match(form,/name="email" type="email"[^>]*required/);
    assert.match(form,/name="message"[^>]*required/);
    assert.match(form,/name="_honey"/);
    assert.match(form,/Send message/);
    assert.match(form,/Cloudflare/);
    assert.doesNotMatch(shared,/mailto:/);
    if (path==='index.html') assert.match(form,/name="project_type"/);
  });
}

function scenario(fetch) {
  const listeners = {};
  const button = {}, feedback = {dataset:{}};
  const message = {value:'  My project  ',setCustomValidity(){},reportValidity(){}};
  const form = {
    action, elements:{'cf-turnstile-response':{value:'token'},message,email:{value:'visitor@example.com'},_honey:{value:''}},
    querySelector:s=>s.startsWith('button')?button:s.startsWith('#')?null:feedback,
    addEventListener:(event,fn)=>{listeners[event]=fn;},
    reset(){message.value='';}
  };
  const stub = {addEventListener(){}};
  const document = {...stub,querySelector:()=>stub,querySelectorAll:s=>s.startsWith('form.compose')?[form]:[]};
  let resets=0;
  runInNewContext(shared,{document,fetch,URL,URLSearchParams,window:{turnstile:{reset(){resets++}}},AbortController,setTimeout,clearTimeout,
    FormData:class extends Map {constructor(f){super(Object.entries(f.elements).map(([k,v])=>[k,v.value]));}}});
  return {resets:()=>resets,form,feedback,button,message,submit:()=>listeners.submit({preventDefault(){}})};
}

test('send once, trim the message, and reset only after confirmed success', async () => {
  let count=0;
  const s=scenario(async (url,opts)=>{
    count++;
    assert.equal(String(url),action);
    assert.equal(opts.body.get('message'),'My project');
    assert.equal(opts.body.get('email'),'visitor@example.com');
    return {ok:true,json:async()=>({success:true})};
  });
  const pending=s.submit();
  assert.ok(s.button.disabled);
  await Promise.all([pending,s.submit()]);
  assert.equal(count,1);
  assert.equal(s.feedback.dataset.state,'sent');
  assert.equal(s.message.value,'');
  assert.equal(s.button.disabled,false);
});

test('keep entries after a rejection, rate limit, or network interruption', async () => {
  for (const result of [{success:'false'},{success:'true'},{success:false,status:429},null]) {
    const s=scenario(async()=>{
      if (!result) throw Error('network');
      return {ok:!result.status,status:result.status,json:async()=>result};
    });
    await s.submit();
    assert.equal(s.feedback.dataset.state,'error');
    assert.ok(s.message.value);
    assert.equal(s.resets(),1);
    assert.equal(s.button.disabled,false);
  }
});

test('ignore the spam trap and empty messages without a request', async () => {
  let calls=0;
  const s=scenario(()=>{calls++;});
  s.form.elements._honey.value='bot';
  await s.submit();
  s.form.elements._honey.value='';
  s.message.value='  ';
  await s.submit();
  assert.equal(calls,0);
});

test('missing Turnstile token preserves the draft and offers direct email',async()=>{
  let sent=0;
  const s=scenario(()=>{sent++});
  s.form.elements['cf-turnstile-response'].value='';
  await s.submit();
  assert.equal(sent,0);
  assert.ok(s.message.value);
  assert.match(s.feedback.textContent,/spam check.*inquiries@/);
});
