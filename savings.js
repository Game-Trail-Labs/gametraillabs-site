'use strict';

// Each example starts with illustrative team-wide monthly volume and minutes per task.
const savings = (() => {
  const tasks = {
    inquiries: {
      title: 'Reply to new customers faster',
      before: 'You read each request, copy the details into a spreadsheet and write a reply from scratch.',
      after: 'The request becomes a customer record. You check a draft that asks for any missing details, then send it.',
      unit: 'Inquiries', sample: [120,12,4], demo: ['#inquiries','See the inquiry demo']
    },
    booking: {
      title: 'Book a job without typing it twice',
      before: 'After a customer agrees to a time, you retype the address and job details into your calendar and send a reminder.',
      after: 'Confirm the appointment once. The job details fill the calendar entry and a reminder goes out at the time you choose.',
      unit: 'Bookings', sample: [60,10,3]
    },
    reporting: {
      title: 'Start the week with the numbers ready',
      before: 'You export orders, combine spreadsheets and check totals before every sales meeting.',
      after: 'Sales and refunds flow into one report. You review unusual changes and decide where to focus.',
      unit: 'Reports', sample: [4,180,30], demo: ['#dashboard','Explore the sales dashboard']
    },
    prices: {
      title: 'Catch price changes before you quote',
      before: 'You compare supplier price lists line by line and copy new prices into your catalog.',
      after: 'Software matches item codes and highlights price jumps. You approve updates and check any unfamiliar items.',
      unit: 'Price lists', sample: [16,60,15], demo: ['#pricing','Try the pricing demo']
    },
    orders: {
      title: 'Spot a shortage before promising delivery',
      before: 'You check stock at each location, update the order and copy the total into a draft invoice.',
      after: 'Software checks both locations and proposes a shipping plan. You approve it or put the order on hold.',
      unit: 'Orders', sample: [240,7,2], demo: ['#operations','Try the order demo']
    },
    hiring: {
      title: 'Get new hires ready for day one',
      before: 'You email several people to arrange paperwork, equipment and account access, then chase each update.',
      after: 'An accepted offer starts a checklist for the role. Each person gets their tasks and a manager approves access.',
      unit: 'New hires', sample: [3,90,25], demo: ['#onboarding','Try the onboarding demo']
    }
  };
  const defaults = [35,3000,100];
  function estimate([volume,before,after,rate,setup,running]) {
    if (![volume,before,after,rate,setup,running].every(v=>Number.isFinite(v) && v>=0) ||
        !Number.isInteger(volume) || after>before) return null;
    const now = volume*before/60;
    const later = volume*after/60;
    const hours = volume*(before-after)/60;
    const value = hours*rate;
    const monthlyNet = value-running;
    const cost = setup+12*running;
    const net = 12*value-cost;
    const months = monthlyNet>0 ? setup/monthlyNet : null;
    return {now,later,hours,value,net,months,roi:cost>0?net/cost*100:null};
  }

  const fmt = new Intl.NumberFormat('en-US',{maximumFractionDigits:1});
  const amount = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:2,minimumFractionDigits:0});
  const money = value => Math.abs(value)<0.005 ? '$0' : amount.format(value);
  const hours = value => value>0 && value<0.1 ? '<0.1' : fmt.format(value);
  function payback(months) {
    if (months===null) return 'No payback';
    if (!months) return 'Immediate';
    if (months<1) return 'Under 1 month';
    if (months>120) return 'Over 10 years';
    return fmt.format(months)+(fmt.format(months)==='1'?' month':' months');
  }

  function init(doc) {
    const get = id=>doc.getElementById(id);
    const section = get('savings');
    if (!section) return;
    const picker=section.querySelector('.task-picker');
    const options=[...picker.querySelectorAll('button')];
    const message=get('description');
    const originalHint=message.placeholder;
    const fields=['volume','before-min','after-min','rate','setup','running'].map(get);
    const share=get('estimate-share'), include=get('include-estimate'), data=get('estimate-data');
    let active, summary='';
    const text=(id,value)=>{get(id).textContent=value;};
    function refresh() {
      const values=fields.map(field=>field.valueAsNumber);
      const [volume,before,after,rate,setup,running]=values;
      const invalid=fields.find(field=>!field.validity.valid);
      const output=invalid?null:estimate(values);
      // Any changed assumption requires fresh consent to share the updated figures.
      include.checked=false;
      data.disabled=true;
      data.value='';
      share.hidden=true;
      summary='';
      message.placeholder=originalHint;
      get('estimate-output').hidden=!output;
      get('value-error').hidden=Boolean(output);
      get('assumption-line').hidden=!output;
      if (!output) {
        text('value-error',invalid ? invalid.labels[0].textContent.trim()+' — '+invalid.validationMessage :
          'The time after automation is higher than the time today. This change would add work. Try another task or adjust the times.');
        return;
      }
      const {now,later,hours:saved,value,net,months,roi}=output;
      const savedLabel=hours(saved)+(hours(saved)==='1'?' hour':' hours');
      text('time-saved',savedLabel);
      text('hours-now',hours(now)+' hr');
      text('hours-after',hours(later)+' hr');
      get('bar-now').style.width=now?'100%':'0%';
      get('bar-after').style.width=(now?later/now*100:0)+'%';
      text('monthly-value',money(value));
      text('net-year',money(net));
      text('return-rate',roi===null?'No costs entered':fmt.format(roi)+'%');
      text('payback',payback(months));
      text('assumption-line','Based on '+money(rate)+'/hour, '+money(setup)+' upfront and '+money(running)+'/month. '+
        (net<0?'Costs exceed the value of time saved in year one.':'Time saved only reduces expenses if spending falls.'));

      summary=active.unit+' per month — '+volume+'. '+before+' min now, '+after+' min after. '+
        money(rate)+'/hour, '+money(setup)+' setup, '+money(running)+'/month. Estimated '+savedLabel+' saved per month and '+money(net)+' in first-year net value.';
    }
    function choose(button,reset=false) {
      active=tasks[button.dataset.task];
      options.forEach(item=>item.setAttribute('aria-pressed',String(item===button)));
      text('task-title',active.title);
      text('task-before',active.before);
      text('task-after',active.after);
      text('task-unit',active.unit+' per month');
      const demo=get('task-demo');
      const [href,label]=active.demo || ['#contact','Discuss scheduling'];
      demo.href=href;
      demo.firstChild.textContent=label+' ';
      const preset=reset ? active.sample.concat(defaults) : active.sample;
      preset.forEach((v,i)=>{fields[i].value=v;});
      refresh();
    }
    function startInquiry() {
      if (!message.value.trim()) {
        get('topic').value='Workflow automation';
        message.placeholder='Tell us about '+active.unit.toLowerCase()+' and what takes the most time.';
      }
      text('estimate-summary',summary);
      share.hidden=!summary;
    }
    include.addEventListener('change',()=>{
      data.disabled=!(include.checked && summary);
      data.value=data.disabled?'':summary;
    });
    get('discuss-task').addEventListener('click',startInquiry);
    get('task-demo').addEventListener('click',()=>{if(!active.demo) startInquiry();});
    get('project').addEventListener('reset',()=>{
      data.disabled=true;
      data.value='';
      share.hidden=true;
      message.placeholder=originalHint;
    });
    for(const field of fields) field.addEventListener('input',refresh);
    options.forEach(button=>button.addEventListener('click',()=>{
      if(button.getAttribute('aria-pressed')!=='true') choose(button);
    }));
    get('restore-sample').addEventListener('click',()=>choose(options.find(b=>tasks[b.dataset.task]===active),true));
    text('cost-toggle','Adjust costs & see the math');
    choose(options[0],true);
    picker.hidden=get('time-controls').hidden=get('cost-controls').hidden=false;
  }
  return {tasks,defaults,estimate,payback,init};
})();
if (typeof module!=='undefined') module.exports=savings;
if (typeof document!=='undefined') savings.init(document);
