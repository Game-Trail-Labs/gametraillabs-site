const {test}=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {tasks,defaults,estimate,payback,init}=require('../savings.js');
const page=readFileSync(join(__dirname,'..','index.html'),'utf8');

test('monthly team time, total first-year costs and break-even use consistent units',()=>{
  const x=estimate([120,12,4,35,3000,100]);
  assert.deepEqual([x.now,x.later,x.hours,x.value,x.net,x.roi],[24,8,16,560,2520,60]);
  assert.equal(x.months,3000/460);
  assert.equal(payback(x.months),'6.5 months');
  const y=estimate([195,20,6,35,5000,100]);
  assert.equal(y.hours*12,546);
  assert.equal(y.net,12910);
  assert.equal(Math.round(y.roi),208);
});

test('zero cost, low demand and negative returns are not disguised',()=>{
  assert.equal(estimate([100,15,9,40,0,0]).roi,null);
  assert.equal(payback(estimate([100,15,9,40,0,0]).months),'Immediate');
  for (const x of [[0,12,4,...defaults],[50,10,10,...defaults],[60,4,2,50,3000,100]]) {
    assert.equal(estimate(x).months,null);
    assert.ok(estimate(x).net<0);
  }
  assert.equal(estimate([60,10,5,50,2400,50]).roi,0);
  assert.equal(estimate([60,10,5,50,2400,50]).months,12);
  assert.equal(estimate([1,1,2,...defaults]),null);
  for (const value of [-1,Infinity,NaN,1.5]) assert.equal(estimate([value,10,2,...defaults]),null);
});

test('all task examples have outputs and valid destinations, including a low-volume example',()=>{
  assert.deepEqual([...page.matchAll(/data-task="(\w+)"/g)].map(m=>m[1]),Object.keys(tasks));
  const list=Object.values(tasks);
  for(const task of list) {
    assert.ok(estimate([...task.sample,...defaults]).hours>0);
    if(task.demo) assert.ok(page.includes('id="'+task.demo[0].slice(1)+'"'));
  }
  assert.ok(list.some(t=>estimate([...t.sample,...defaults]).net<0));
  assert.match(page,/name="estimate" id="estimate-data" disabled/);
  assert.doesNotMatch(readFileSync(join(__dirname,'..','savings.js'),'utf8'),/fetch\(|XMLHttpRequest|localStorage|sessionStorage/);
});

function ui(){
  const control=()=>({
    style:{},firstChild:{},value:'',validity:{valid:true},labels:[{textContent:'Minutes'}],
    setAttribute(k,v){this[k]=v;},getAttribute(k){return this[k];},
    addEventListener(k,f){this[k]=f;},get valueAsNumber(){return Number(this.value);}
  });
  const ids=Object.fromEntries([...page.matchAll(/ id="([^"]+)"/g)].map(m=>[m[1],control()]));
  const buttons=Object.keys(tasks).map(task=>({...control(),dataset:{task}}));
  ids.savings.querySelector=()=>({querySelectorAll:()=>buttons});
  init({getElementById:id=>ids[id]});
  return {ids,buttons};
}
test('changing tasks resets time, preserves costs and updates demo links',()=>{
  const {ids,buttons}=ui();
  assert.equal(ids['net-year'].textContent,'$2,520');
  ids.setup.value='7000';
  ids.setup.input();
  for (const b of buttons) {
    b.click();
    assert.equal(ids['task-title'].textContent,tasks[b.dataset.task].title);
    assert.equal(ids['task-demo'].href,tasks[b.dataset.task].demo?.[0]||'#contact');
    assert.equal(ids.setup.value,'7000');
  }
  ids['restore-sample'].click();
  assert.equal(ids.setup.value,3000);
  assert.match(ids['net-year'].textContent,/^-/);
  ids['after-min'].value=1000;
  ids['after-min'].input();
  assert.equal(ids['estimate-output'].hidden,true);
  assert.equal(ids['value-error'].hidden,false);
});

test('sharing requires opt-in, preserves user messages and revokes consent after edits or submission',()=>{
  const {ids}=ui();
  ids.description.value='Keep this';
  ids['discuss-task'].click();
  assert.equal(ids.description.value,'Keep this');
  const box=ids['include-estimate'],data=ids['estimate-data'];
  assert.equal(data.disabled,true);
  box.checked=true;box.change();
  assert.equal(data.disabled,false);
  assert.equal(data.value,ids['estimate-summary'].textContent);
  ids.volume.value=300;
  ids.volume.input();
  assert.equal(data.disabled,true);
  assert.equal(data.value,'');
  ids['discuss-task'].click();
  box.checked=true;box.change();
  assert.match(data.value,/300/);
  ids.project.reset();
  assert.equal(data.disabled,true);
  assert.equal(ids['estimate-share'].hidden,true);
});
