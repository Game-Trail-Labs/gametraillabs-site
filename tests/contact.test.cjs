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

function scenario(fetch, width=450) {
  const widget={clientWidth:width,dataset:{size:"flexible"}};
  const listeners = {};
  const label = {textContent:'Send message'};
  const button = {querySelector:s=>s==='span'?label:null}, feedback = {dataset:{},scrollIntoView(){}}, direct = {hidden:true,scrollIntoView(){}};
  const field=value=>({value,setCustomValidity(text){this.problem=text},reportValidity(){}});
  const message = {...field('  My project  '),maxLength:850};
  const remaining = {hidden:true,classList:{toggle(){}}};
  const retry={addEventListener(k,f){this[k]=f;}},helpText={dataset:{}};
  const help={hidden:true,querySelector:s=>s==='button'?retry:helpText};
  const win={turnstile:{reset(){resets++}}};
  const form = {
    action, elements:{contact_name:field('  Sam  '),company:field(''),phone:field(''),'cf-turnstile-response':{value:'token'},message,email:{value:'visitor@example.com'},_honey:{value:''}},
    querySelector:s=>s==='.remaining'?remaining:s==='.cf-turnstile'?widget:s==='.verification-help'?help:s.startsWith('button')?button:s==='[role=status]'?helpText:s==='.feedback'?feedback:s==='.send-fallback'?direct:null,
    addEventListener:(event,fn)=>{listeners[event]=fn;},
    reset(){message.value='';}
  };
  const stub = {addEventListener(){}};
  const document = {...stub,querySelector:()=>stub,querySelectorAll:s=>s.startsWith('form.compose')?[form]:[]};
  let resets=0;
  runInNewContext(shared,{document,fetch,URL,URLSearchParams,window:win,AbortController,setTimeout,clearTimeout,
    FormData:class extends Map {constructor(f){super(Object.entries(f.elements).map(([k,v])=>[k,v.value]));}}});
  return {remaining,input:()=>listeners.input({target:message}),widget,label,direct,help,helpText,win,retry,resets:()=>resets,form,feedback,button,message,submit:()=>listeners.submit({preventDefault(){}})};
}

test('send once, trim the message, and reset only after confirmed success', async () => {
  let count=0;
  const s=scenario(async (url,opts)=>{
    count++;
    assert.equal(String(url),action);
    assert.equal(opts.body.get('message'),'Name: Sam\n\nMy project');
    assert.equal(opts.body.get('email'),'visitor@example.com');
    return {ok:true,json:async()=>({success:true})};
  });
  const pending=s.submit();
  assert.ok(s.button.disabled);
  await Promise.all([pending,s.submit()]);
  assert.equal(count,1);
  s.win.verificationReady();
  assert.equal(s.label.textContent,'Message sent');
  assert.ok(s.direct.hidden);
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
  assert.equal(s.feedback.dataset.state,'error');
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
  assert.equal(s.help.hidden,false);
  assert.match(s.helpText.textContent,/spam check.*email/);
});

test('verification recovery never clears the draft or sends a message on retry',async()=>{
  let sends=0;
  const s=scenario(async()=>{sends++;return {ok:false,status:403,json:async()=>({success:false})};});
  s.win.verificationError('600010');
  assert.equal(s.help.hidden,false);
  assert.match(s.helpText.textContent,/600010/);
  s.retry.click();
  assert.equal(s.resets(),1);
  assert.equal(sends,0);
  s.win.verificationTimeout();
  assert.match(s.helpText.textContent,/timed out/);
  s.win.verificationReady();
  assert.ok(s.help.hidden);
  await s.submit();
  assert.equal(s.help.hidden,false);
  assert.equal(sends,1);
  assert.ok(s.message.value);
  s.win.verificationReady();
  assert.match(s.feedback.textContent,/Tap Send message/);
  delete s.win.turnstile;
  s.retry.click();
  assert.match(s.helpText.textContent,/didn’t load/);
  assert.equal(sends,1);
});

test('narrow widgets select compact mode before Cloudflare renders',()=>{
  assert.equal(scenario(()=>{},260).widget.dataset.size,'compact');
  assert.equal(scenario(()=>{},370).widget.dataset.size,'flexible');
  for (const path of ['index.html','agencies.html']) {
    const h=read(path);
    assert.ok(h.indexOf('src="shared.js') < h.indexOf('src="https://challenges.cloudflare.com'));
    assert.match(h,/data-error-callback="verificationError"/);
    assert.match(h,/class="verification-help" hidden[\s\S]*Retry verification[\s\S]*mailto:inquiries@/);
  }
});


test('sending and failure remain visible when the verification panel is hidden',async()=>{
  for (const status of [400,429,502,503]) {
    const s=scenario(async()=>({ok:false,status,json:async()=>({success:false})}));
    s.win.verificationReady();
    const pending=s.submit();
    assert.equal(s.feedback.dataset.state,'sending');
    assert.equal(s.label.textContent,'Sending…');
    await pending;
    s.win.verificationReady();
    assert.ok(s.help.hidden);
    assert.equal(s.feedback.dataset.state,'error');
    assert.match(s.feedback.textContent,new RegExp(String(status)));
    assert.equal(s.direct.hidden,false);
    assert.equal(s.label.textContent,'Send message');
    assert.ok(s.message.value);
  }
});
test('both forms place the submission result outside the hidden verification help',()=>{
  for(const path of ['index.html','agencies.html']) {
    const html=read(path);
    const form=html.match(/<form [^>]*class="compose"[^>]*>[\s\S]*?<\/form>/)[0];
    const outside=form.replace(/<div class="verification-help" hidden>[\s\S]*?<\/div>/,'');
    assert.match(outside,/<div role="status" class="feedback"[^>]*><\/div>/);
    assert.match(outside,/class="send-fallback" hidden>[\s\S]*mailto:inquiries@/);
    assert.match(outside,/<span>Send message<\/span>/);
  }
});

test('contact forms collect a required name, optional phone and company with autofill',()=>{
  for (const path of ['index.html','agencies.html']) {
    const form=read(path).match(/<form [^>]*class="compose"[^>]*>[\s\S]*?<\/form>/)[0];
    for (const [key,auto,required] of [['contact_name','name',true],['phone','tel',false],['company','organization',false]]) {
      const input=form.match(new RegExp('<input [^>]*name="'+key+'"[^>]*>'))[0];
      assert.ok(input.includes('autocomplete="'+auto+'"'));
      assert.equal(input.includes('required'),required);
      const id=input.match(/id="([^"]+)"/)[1];
      assert.ok(form.includes('for="'+id+'"'));
      if (key==='phone') assert.match(input,/type="tel"/);
    }
    assert.match(form,/Prefer a call\?/);
  }
});

test('reject whitespace names and short phone numbers and preserve long drafts',async()=>{
  let sends=0;
  const s=scenario(()=>{sends++});
  const {contact_name:name,phone}=s.form.elements;
  name.value='  ';
  await s.submit();
  assert.match(name.problem,/name/);
  name.value='Sam';
  phone.value='123';
  s.input();
  await s.submit();
  assert.match(phone.problem,/phone/);
  phone.value='';
  s.message.value='a'.repeat(840);
  s.input();
  await s.submit();
  assert.equal(sends,0);
  assert.equal(s.message.value.length,840);
  assert.equal(s.remaining.hidden,false);
  assert.match(s.message.problem,/1 character\./);
  s.message.value='a'.repeat(839);
  s.input();
  assert.equal(s.message.problem,'');
  assert.equal(s.remaining.textContent,'0 characters left');
});

for(const kind of ['project','agency']) for(const optional of [true,false]){
  test(kind+' submission passes the Worker with optional fields '+(optional?'filled':'empty'),async t=>{
    const worker = require('../_contact/worker.mjs').default;
    const messages=[];
    t.mock.method(globalThis,'fetch',async()=>Response.json({success:true,hostname:'gametraillabs.com',action:kind}));
    const env={CONTACT_TO:'example@gmail.com',TURNSTILE_SECRET:'fixture',
      CONTACT_LIMIT:{async limit(){return {success:true}}},
      CONTACT_EMAIL:{async send(m){messages.push(m);return {messageId:'example-id'}}}};
    const s=scenario(async(url,opts)=>{
      const req=new Request(url,{...opts,headers:{Origin:'https://gametraillabs.com','CF-Connecting-IP':'192.0.2.7'}});
      return worker.fetch(req,env);
    });
    s.form.action='https://example.workers.dev/contact/'+kind;
    const fields=s.form.elements;
    fields.contact_name.value='  Zoë O’Neil  ';
    if(optional){
      fields.company.value='  Café & Co.  ';
      fields.phone.value=' +1 (512) 555-0134 ext. 12 ';
    }
    if(kind==='project'){
      fields.project_type={value:'Custom software & apps'};
      fields.estimate={value:'16 hours per month'};
    }
    const pending=s.submit();
    assert.ok(fields.company.disabled && fields.phone.disabled && fields.contact_name.disabled);
    await pending;
    assert.equal(s.feedback.dataset.state,'sent');
    assert.equal(messages.length,1);
    const [mail]=messages;
    assert.equal(mail.replyTo,'visitor@example.com');
    assert.match(mail.text,/Name: Zoë O’Neil\n/);
    assert.equal(mail.text.includes('Phone: +1 (512) 555-0134 ext. 12'),optional);
    assert.equal(mail.text.includes('Company: Café & Co.'),optional);
    if(!optional) assert.doesNotMatch(mail.text,/Phone:|Company:/);
    assert.equal(mail.text.includes('16 hours per month'),kind==='project');
    assert.match(mail.text,/\n\nMy project$/);
  });
}
