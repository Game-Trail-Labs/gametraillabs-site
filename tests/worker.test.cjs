const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {default: worker}=require('../_contact/worker.mjs');
const {config}=require('../_contact/configure.mjs');
const origin='https://gametraillabs.com';
const submitted={email:'visitor+web@example.org', message:'  Test message\n✓  ',_honey:'','cf-turnstile-response':'dummy-token'};
const to='example@gmail.com';

function setup(t) {
  const mail=[],checks=[],limits=[],logs=[];
  t.mock.method(console,'error',(...args)=>logs.push(args));
  const env={
    CONTACT_EMAIL:{async send(m){mail.push(m);return {messageId:'123'};}},
    CONTACT_LIMIT:{async limit({key}){limits.push(key);return {success:true};}},
    CONTACT_TO:to,TURNSTILE_SECRET:'fixture'
  };
  const verdict={success:true,hostname:'gametraillabs.com',action:'project'};
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    checks.push({url,body:init.body,headers:init.headers,redirect:init.redirect});
    return Response.json(verdict);
  });
  async function post(fields={},options={}) {
    const method=options.method||'POST';
    const action=options.action||'project';
    const body=new URLSearchParams({...submitted,...(action==='project'?{project_type:'Not sure yet'}:{}),...fields});
    if (options.duplicate) body.append('email','nobody@example.org');
    const req=new Request('https://worker.example/contact/'+action,{
      method,headers:{origin,'CF-Connecting-IP':'192.0.2.7',...options.headers},
      body: method==='GET'?undefined:body
    });
    return worker.fetch(req,env);
  }
  return {env,mail,checks,limits,verdict,post,logs};
}

test('configuration restricts the email binding and deploys no routes or secrets',()=>{
  const c=config(to);
  assert.equal(c.send_email[0].destination_address,to);
  assert.equal(c.vars.CONTACT_TO,to);
  assert.deepEqual(c.ratelimits[0].simple,{limit:5,period:60});
  assert.ok(!c.routes && !c.vars.TURNSTILE_SECRET);
  assert.throws(()=>config(''));
});

for (const action of ['project','agency']) {
  test(action+' uses Siteverify and sends one plain-text message to a server-only address',async t=>{
    const s=setup(t);
    s.verdict.action=action;
    const result=await s.post(action==='project'?{estimate:'16 hours'}:{},{action});
    assert.equal(result.status,200);
    assert.equal(result.headers.get('Access-Control-Allow-Origin'),origin);
    assert.deepEqual(await result.json(),{success:true});
    assert.deepEqual(s.limits,['gtl-contact:192.0.2.7']);
    assert.equal(s.checks[0].url,'https://challenges.cloudflare.com/turnstile/v0/siteverify');
    assert.equal(s.checks[0].headers['Content-Type'],'application/json');
    assert.equal(s.checks[0].redirect,'manual');
    assert.deepEqual(JSON.parse(s.checks[0].body),{secret:'fixture',response:'dummy-token',remoteip:'192.0.2.7'});
    assert.equal(s.mail.length,1);
    const [m]=s.mail;
    assert.equal(m.to,to);
    assert.equal(m.from,'inquiries@gametraillabs.com');
    assert.equal(m.replyTo,submitted.email);
    assert.match(m.subject,action==='agency'?/Agency/:/Project/);
    assert.match(m.text,/Test message\n✓$/);
    assert.equal(m.text.includes('16 hours'),action==='project');
    assert.ok(!m.html && !m.cc && !m.bcc);
  });
}
test('accept each project type currently offered by the site',async t=>{
  const s=setup(t);
  const html=readFileSync(join(__dirname,'../index.html'),'utf8');
  for(const [,label] of html.matchAll(/<option>([^<]+)<\/option>/g)){
    assert.equal((await s.post({project_type:label.replaceAll('&amp;','&')})).status,200);
  }
});
test('reject other origins, paths, methods and unsupported bodies',async t=>{
  const s=setup(t);
  for(const opts of [{headers:{origin:'https://gametraillabs.com.example.org'}},{headers:{origin:'null'}}]){
    const r=await s.post({},opts);
    assert.equal(r.status,403);
    assert.equal(r.headers.get('Access-Control-Allow-Origin'),null);
  }
  assert.equal((await s.post({},{action:'elsewhere'})).status,404);
  assert.equal((await s.post({},{method:'GET'})).status,405);
  assert.equal((await s.post({},{headers:{'Content-Type':'text/plain'}})).status,415);
  assert.equal((await s.post({message:'x'.repeat(17000)})).status,413);
  assert.equal(s.checks.length+s.mail.length,0);
});
test('reject unexpected fields, duplicate keys, email injection, trap and bad lengths',async t=>{
  const s=setup(t);
  for (const fields of [{to:'other@example.com'},{from:'spoof@example.com'},{_subject:'fake'},
    {email:'a@b.com\r\nBcc:bad@example.org'},{email:'bad@ex.com,other@ex.com'},
    {email:'b..c@example.com'},{email:'a@localhost'},{email:'a'.repeat(65)+'@example.com'},
    {message:'  '},{message:'x'.repeat(851)},{project_type:'Other'},{estimate:'bad\ndata'},
    {'cf-turnstile-response':''},{'cf-turnstile-response':'a'.repeat(2049)},{_honey:'bot'}]) {
    assert.equal((await s.post(fields)).status,400);
  }
  assert.equal((await s.post({},{duplicate:true})).status,400);
  assert.equal((await s.post({estimate:'test'},{action:'agency'})).status,400);
  assert.equal(s.checks.length+s.mail.length,0);
});
test('wrong action, hostname and invalid or replayed tokens cannot send mail',async t=>{
  const s=setup(t);
  for(const field of ['action','hostname','success']){
    const original=s.verdict[field];s.verdict[field]='false';
    assert.equal((await s.post()).status,403);
    s.verdict[field]=original;
  }
  assert.equal(s.mail.length,0);
});
test('rate limit and missing bindings fail closed before verification',async t=>{
  const s=setup(t);
  s.env.CONTACT_LIMIT.limit=async()=>({success:false});
  const r=await s.post();
  assert.equal(r.status,429);
  assert.equal(r.headers.get('retry-after'),'60');
  delete s.env.CONTACT_LIMIT;
  assert.equal((await s.post()).status,503);
  delete s.env.TURNSTILE_SECRET;
  assert.equal((await s.post()).status,503);
  assert.equal(s.checks.length+s.mail.length,0);
});
test('provider failures never report success or leak error details',async t=>{
  const s=setup(t);
  s.env.CONTACT_EMAIL.send=async()=>({});
  assert.equal((await s.post()).status,502);
  s.env.CONTACT_EMAIL.send=async()=>{throw Error('sensitive');};
  const r=await s.post();
  assert.equal(r.status,503);
  assert.deepEqual(await r.json(),{success:false});
  globalThis.fetch=async()=>{throw Error('network');};
  assert.equal((await s.post()).status,503);
});

test('identify missing configuration before verification without disclosing values',async t=>{
  const s=setup(t);
  for(const [key,label] of Object.entries({CONTACT_TO:'recipient',CONTACT_EMAIL:'email-binding',
    CONTACT_LIMIT:'rate-binding',TURNSTILE_SECRET:'turnstile-secret'})){
    const value=s.env[key];
    delete s.env[key];
    const result=await s.post();
    assert.equal(result.status,503);
    assert.deepEqual(await result.json(),{success:false});
    assert.deepEqual(s.logs.pop(),['gtl-contact','project','config',label]);
    s.env[key]=value;
  }
  assert.equal(s.checks.length+s.mail.length,0);
});

test('distinguish unavailable verifier from invalid visitor response and suppress sensitive details',async t=>{
  const s=setup(t);
  s.verdict.success=false;
  for (const [code,reason] of [['invalid-input-secret','secret-rejected'],['internal-error','upstream-error']]){
    s.verdict['error-codes']=[code,submitted.email];
    assert.equal((await s.post()).status,503);
    assert.deepEqual(s.logs.pop(),['gtl-contact','project','siteverify',reason]);
  }
  s.verdict['error-codes']=['timeout-or-duplicate'];
  assert.equal((await s.post()).status,403);
  assert.equal(s.logs.length,0);
  globalThis.fetch=async()=>new Response('private response',{status:500});
  assert.equal((await s.post()).status,503);
  assert.deepEqual(s.logs,[['gtl-contact','project','siteverify','upstream-http']]);
  assert.equal(s.mail.length,0);
});

test('only fixed error codes reach the live tail, never raw provider errors or an automatic resend',async t=>{
  const s=setup(t);
  s.verdict.action='agency';
  let calls=0;
  for(const [code,reason] of [['E_SENDER_DOMAIN_NOT_CONFIGURED','E_SENDER_DOMAIN_NOT_CONFIGURED'],
    ['E_RECIPIENT_NOT_ALLOWED','E_RECIPIENT_NOT_ALLOWED'],[submitted.email,'exception']]){
    s.env.CONTACT_EMAIL.send=async()=>{
      calls++;
      throw Object.assign(new Error(JSON.stringify(submitted)),{code});
    };
    const result=await s.post({},{action:'agency'});
    assert.equal(result.status,503);
    assert.deepEqual(await result.json(),{success:false});
    assert.deepEqual(s.logs.pop(),['gtl-contact','agency','email',reason]);
  }
  assert.equal(calls,3);
  assert.equal(s.logs.length,0);
});

test('rate limit outages never trigger Siteverify or email',async t=>{
  const s=setup(t);
  s.env.CONTACT_LIMIT.limit=async()=>{throw Error('private detail');};
  assert.equal((await s.post()).status,503);
  assert.deepEqual(s.logs,[['gtl-contact','project','rate-limit','exception']]);
  assert.equal(s.checks.length+s.mail.length,0);
});

test('Siteverify redirects fail closed without following the redirect or sending mail',async t=>{
  const s=setup(t);
  globalThis.fetch=async(url,init)=>{
    assert.equal(init.redirect,'manual');
    return new Response(null,{status:302,headers:{Location:'https://example.org/'}});
  };
  assert.equal((await s.post()).status,503);
  assert.deepEqual(s.logs,[['gtl-contact','project','siteverify','upstream-http']]);
  assert.equal(s.mail.length,0);
});
