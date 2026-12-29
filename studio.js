'use strict';

// Keep bookmarks to the former homepage sections working after the page split.
function followOldLinks() {
  if (location.hash === '#fees') select('#fees').open = true;
  if (location.hash === '#insights') location.replace('#faq');
  if (location.hash === '#products' && !select('#products')) location.replace('products.html');
  if (location.hash === '#revenue' && !select('#revenue')) location.replace('agencies.html#revenue');
}
followOldLinks();
window.addEventListener('hashchange',followOldLinks);

const sections = [...document.querySelectorAll('main > section')];
const navLinks = [...nav.querySelectorAll('a')];
function markSection() {
  if (select('#home').hidden) return;
  let active = 'home';
  for (const section of sections) {
    if (!section.hidden && section.getBoundingClientRect().top <= 120) active = section.id;
  }
  if (active === 'experience') active = 'work';
  if (active === 'faq') active = 'process';
  if (window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) active = 'contact';
  for (const entry of navLinks) {
    if (entry.hash === '#' + active) entry.setAttribute('aria-current','location');
    else entry.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', markSection, {passive:true});
window.addEventListener('resize', markSection);
markSection();

const solutions = {
  ai: [
    'We add AI search, document analysis and drafting to the tools your team already uses. You choose which sources the assistant can read and who reviews its work.',
    'A support assistant finds the relevant warranty terms, links to the original policy and drafts a reply for a team member to check.',
    '#demo', 'Try the assistant'
  ],
  auto: [
    'We map the steps in a recurring process, set up rules for routine work and send exceptions to the right person.',
    'When a new hire accepts an offer, create a checklist, notify IT about equipment and remind the manager about any unfinished steps.',
    '#onboarding', 'Try onboarding'
  ],
  apps: [
    'We design, build and maintain software for your team and your customers.',
    'We built and published Don’t Panic, an iOS app with guided exercises, iCloud sync, progress charts and subscriptions.',
    select('#app-study').getAttribute('href'), 'See our work →'
  ],
  data: [
    'We combine records from separate tools, check for duplicates and agree on what each metric means. Your team can trace the numbers back to the underlying records.',
    'A dashboard shows how online, retail and wholesale orders contribute to sales and flags channels that need a closer look.',
    '#dashboard', 'Explore the dashboard'
  ],
  systems: [
    'We connect business software through APIs and data imports. We define which system owns each field and flag failed updates for review.',
    'When a salesperson confirms an order, reserve the items in inventory, create a draft invoice and return the order status to the sales team.',
    '#operations', 'Try the order sync'
  ],
  agents: [
    'We build AI agents that work through several steps across your tools. You decide what they can access, which actions they can take and when they must ask for approval.',
    'An agent checks for delayed shipments, looks up affected orders and delivery commitments, then prepares a list of customers to contact and drafts an update for each one.',
    '#operations', 'Try the agent'
  ]
};
const dialog = select('dialog');
document.querySelectorAll('.card').forEach(card => {
  card.addEventListener('click', () => {
    const [copy, example, link, label] = solutions[card.dataset.info];
    select('#info-title').textContent = card.querySelector('strong').textContent;
    select('#info-copy').textContent = copy;
    select('#app-services').hidden = card.dataset.info !== 'apps';
    select('#service-example').textContent = example;
    const demo = select('#example-link');
    demo.hidden = !link;
    if (link) {
      demo.href = link;
      demo.textContent = label;
    }
    dialog.showModal();
    dialog.scrollTop = 0;
  });
});
select('#example-link').addEventListener('click', () => dialog.close());
dialog.querySelector('a.btn').addEventListener('click', () => {
  select('#topic').value = select('#info-title').textContent;
  dialog.close();
});
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
});

const supplier = select('#supplier');
const changes = select('#changes');
const approve = select('#approve');
const automate = select('#automate');
const policy = select('#policy');
const rules = policy.textContent;
const money = new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'});
const formatPrice = cents => cents === null ? '—' : money.format(cents/100);
const reading = select('#reading');
let sample = 0;
let rows = [];
let decision = new Set();

function updateCount() {
  const n = decision.size;
  approve.textContent = n ? 'Approve ' + n + (n === 1 ? ' update' : ' updates') : 'No updates selected';
  approve.disabled = !n;
  reading.textContent = rows.length + ' lines reviewed. ' + n + ' updates selected.';
}

function part(parent, tag, content, className) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  el.textContent = content;
  parent.append(el);
  return el;
}

function renderChanges(done) {
  changes.replaceChildren();
  if (!rows.length) part(changes,'p','Enter a price above or choose the next sample.','fine');
  rows.forEach((row,i) => {
    const chosen = decision.has(i);
    const item = part(changes, !done && row.eligible ? 'label' : 'div', '', 'item');
    if (done || !row.eligible) {
      part(item,'span', chosen ? '✓' : '–', chosen ? 'tick' : 'dash');
    } else {
      const box = part(item,'input','');
      box.type = 'checkbox';
      box.checked = chosen;
      box.addEventListener('change', () => {
        if (box.checked) decision.add(i);
        else decision.delete(i);
        updateCount();
      });
    }
    const title = part(item,'span',row.name);
    part(title,'small',row.sku);
    const values = part(item,'span','', 'prices');
    if (row.next !== null) {
      if (row.old !== null && row.old !== row.next) part(values,'span',formatPrice(row.old) + ' → ');
      part(values,'b',formatPrice(row.next));
    }
    const held = row.reason !== 'Unchanged';
    const status = done ? (chosen ? 'Updated' : held ? 'On hold' : 'Unchanged') :
      (row.flagged ? 'Review  ' : '') + row.reason;
    const alert = done ? !chosen && held : row.flagged || (!row.eligible && held);
    part(values,'small',status,alert ? 'flag' : held ? 'ready' : '');
  });
}

function review(keepSelections = false) {
  const previous = new Map();
  if (keepSelections && !approve.hidden) {
    rows.forEach((row,i) => {
      if (row.eligible) previous.set(row.sku, {price:row.next,selected:decision.has(i)});
    });
  }
  rows = pricing.analyze(supplier.value);
  decision = new Set();
  rows.forEach((row,i) => {
    if (!row.eligible) return;
    const prior = previous.get(row.sku);
    const selected = prior && prior.price === row.next ? prior.selected : !row.flagged;
    if (selected) decision.add(i);
  });
  select('#review-title').lastChild.textContent = 'Catalog review';
  policy.textContent = rules;
  approve.hidden = false;
  automate.hidden = true;
  renderChanges(false);
  updateCount();
}

function loadSample(index) {
  sample = index;
  supplier.value = pricing.samples[index];
  select('#document-type').textContent = index === 1 ? 'Invoice #408 · Unit prices' : 'Email · Price notice';
  select('#format').textContent = 'Use one code and a dollar price per line. ' + [
    'Try changing $104 to $84 or replacing HX-99 with PL-08.',
    'Try changing the price of PL-08 to $10.40.',
    'Try replacing “price pending” with “is now $82.”'
  ][index];
  review();
}

supplier.addEventListener('input', () => review(true));
select('#sample').addEventListener('click', () => loadSample((sample+1)%pricing.samples.length));
select('#restart').addEventListener('click', () => loadSample(0));
approve.addEventListener('click', () => {
  if (!decision.size) return;
  renderChanges(true);
  select('#review-title').lastChild.textContent = 'Sample catalog updated';
  policy.textContent = decision.size + ' of ' + rows.length + ' lines updated in this demo. Edit the email to start another review.';
  reading.textContent = policy.textContent;
  approve.hidden = true;
  automate.hidden = false;
  automate.focus({preventScroll:true});
});
automate.addEventListener('click', () => { select('#topic').value = 'Workflow automation'; });
loadSample(0);

// Keep demo state when switching between examples. Hash links also let us
// point clients to a specific example without opening the entire catalog.
function showDemo() {
  const links = [...document.querySelectorAll('.switcher a')];
  const active = links.find(link => link.hash === (location.hash || '#demo'));
  if (!active) return;
  for (const link of links) {
    document.getElementById(link.getAttribute('aria-controls')).hidden = link !== active;
    if (link === active) link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange',showDemo);
showDemo();

const question = select('#question');
const suggestions = [...document.querySelectorAll('.questions button')];
function answerQuery(query) {
  const result = examples.search(query);
  question.value = query;
  for (const b of suggestions) b.setAttribute('aria-pressed', String(b.textContent === query));
  select('#policy-answer').textContent = result?.answer ||
    'I couldn’t identify a single policy. Try asking about returns, rush shipping or warranties separately.';
  select('#citation').hidden = !result;
  select('#source-title').textContent = result?.source || '';
  select('#source-text').textContent = result?.excerpt || '';
}
suggestions.forEach(b => b.addEventListener('click', () => answerQuery(b.textContent)));
select('#ask').addEventListener('submit', e => {e.preventDefault(); answerQuery(question.value.trim());});
select('#reset-policy').addEventListener('click', () => answerQuery(suggestions[0].textContent));
answerQuery(suggestions[0].textContent);

const currency = value => '$' + value.toLocaleString('en-US');
const units = select('#units');
const approveOrder = select('#order-approve');
function renderOrder(approved) {
  const qty = units.valueAsNumber;
  const {short,austin,dallas,amount} = examples.plan(qty);
  const committed = approved && !short;
  select('#unit-total').textContent = qty;
  select('#local-stock').textContent = (8 - (committed ? austin : 0)) + ' available';
  select('#remote-stock').textContent = (6 - (committed ? dallas : 0)) + ' available';
  select('#crm-state').textContent = committed ? 'Reserved' : 'Pending';
  select('#billing-state').textContent = committed ? currency(amount) + ' draft' : 'No invoice';
  select('#decision').textContent = short ? 'Hold for review' : committed ? 'Order reserved' :
    dallas ? 'Split the shipment' : 'Ship from Austin';
  select('#reason').textContent = short ?
    'Only 14 units are available. Ask purchasing for ' + short + ' more before promising delivery. All records remain unchanged.' :
    committed ? 'Inventory and CRM updated in this simulation. The invoice is ready for review. Nothing was sent.' :
    'Reserve ' + austin + ' in Austin' + (dallas ? ' and ' + dallas + ' in Dallas' : '') +
    ', update the CRM and draft a ' + currency(amount) + ' invoice.';
  approveOrder.disabled = Boolean(short || committed);
  approveOrder.textContent = short ? 'Insufficient stock' : committed ? 'Plan approved' : 'Approve plan';
}
units.addEventListener('input', () => renderOrder(false));
approveOrder.addEventListener('click', () => renderOrder(true));
select('#order-reset').addEventListener('click', () => {units.value = 12; renderOrder(false);});
renderOrder(false);

const roleField = select('#hire-role');
const locationField = select('#hire-location');
function onboarding(stage) {
  const list = select('#checklist');
  list.replaceChildren();
  select('#hire-phase').textContent = ['Plan ready','Waiting for a manager','Onboarding scheduled'][stage];
  examples.tasks(roleField.value,locationField.value).forEach((task,i) => {
    const status = !stage ? 'Planned' : i < 3 ? 'Queued' : stage === 1 ? 'Approval needed' : 'Approved';
    const row = part(list,'li',task);
    part(row,'small',status,stage === 1 && i === 3 ? 'flag' : stage ? 'ready' : '');
  });
  select('#hire-start').disabled = stage > 0;
  select('#hire-start').textContent = stage ? 'Onboarding started' : 'Start onboarding';
  select('#hire-approve').hidden = stage !== 1;
}
for (const field of [roleField,locationField]) field.addEventListener('change', () => onboarding(0));
select('#hire-start').addEventListener('click', () => {onboarding(1);select('#hire-approve').focus();});
select('#hire-approve').addEventListener('click', () => {onboarding(2);select('#hire-reset').focus({preventScroll:true});});
select('#hire-reset').addEventListener('click', () => {
  roleField.selectedIndex = locationField.selectedIndex = 0;
  onboarding(0);
});
onboarding(0);

const channel = select('#channel');
function dashboard() {
  const {values,total,change,percent} = examples.report(channel.value);
  const chart = select('#sales-chart');
  chart.replaceChildren();
  values.forEach((value,i) => {
    const row = part(chart,'div',['January','February','March'][i],'row');
    part(row,'strong',currency(value));
    const track = part(chart,'div','','track');
    part(track,'span','').style.width = value / Math.max(...values)*100 + '%';
  });
  select('#sales-total').textContent = currency(total) + ' in Q1 sales';
  select('#sales-trend').textContent = 'March sales were ' + currency(Math.abs(change)) +
    ' (' + percent + '%) ' + (change > 0 ? 'higher' : 'lower') + ' than January.';
  select('#sales-insight').textContent = {
    all:'Online and wholesale gains offset a decline in retail. Select Retail to see how much sales fell.',
    online:'Online sales gained the most dollars of any channel. Compare order volume and average order size to see what drove the increase.',
    retail:'Sales fell in both months. Check foot traffic and inventory gaps before changing the sales forecast.',
    wholesale:'The largest increase came in February. Check which customers reordered in March before projecting growth.'
  }[channel.value];
}
channel.addEventListener('change',dashboard);
dashboard();

const inquiry = select('#inquiry');
const reply = select('#reply');
const accept = select('#accept');
const redraft = select('#redraft');
const leadCta = select('#lead-cta');
const badge = select('#lead-badge');
const feedback = select('#lead-status');
let currentLead;
let draftSource;
let customized = false;

function leadStatus() {
  const stale = customized && draftSource !== inquiry.value;
  const ready = currentLead.canApprove && !stale && Boolean(reply.value.trim());
  badge.textContent = ready ? 'Ready for review' : 'Needs attention';
  badge.className = ready ? 'ready' : 'flag';
  feedback.textContent = stale ? 'Message changed. Regenerate to replace your edited draft.' :
    !reply.value.trim() && currentLead.canApprove ? 'Enter a reply or regenerate the draft.' : currentLead.status;
  accept.hidden = false;
  accept.disabled = !ready;
  leadCta.hidden = true;
  redraft.hidden = !customized;
}

function generateReply() {
  customized = false;
  draftSource = inquiry.value;
  reply.value = currentLead.draft;
  leadStatus();
}

function readInquiry() {
  currentLead = leads.analyze(inquiry.value);
  for (const field of ['name','contact','service','when']) {
    const output = select('#lead-'+field);
    output.textContent = currentLead[field] || (field === 'service' ? 'Check request' : 'Not provided');
    output.classList.toggle('flag',!currentLead[field]);
  }
  if (!customized) generateReply();
  else leadStatus();
}

function chooseInquiry(index) {
  for (const [i,button] of [...select('#scenarios').children].entries()) {
    button.setAttribute('aria-pressed',String(i === index));
  }
  inquiry.value = leads.samples[index].text;
  select('#lead-hint').textContent = leads.samples[index].hint;
  customized = false;
  readInquiry();
}
leads.samples.forEach((sample,i) => {
  const button = part(select('#scenarios'),'button',sample.label);
  button.type = 'button';
  button.addEventListener('click', () => chooseInquiry(i));
});
select('#lead-reset').addEventListener('click',() => chooseInquiry(3));
inquiry.addEventListener('input',readInquiry);
reply.addEventListener('input',() => {
  customized = reply.value !== currentLead.draft;
  if (!customized) draftSource = inquiry.value;
  leadStatus();
});
redraft.addEventListener('click',() => {
  generateReply();
  reply.focus();
});
accept.addEventListener('click',() => {
  if (accept.disabled) return;
  badge.textContent = 'Approved';
  feedback.textContent = 'Draft approved in this demo. No message was sent.';
  accept.hidden = true;
  leadCta.hidden = false;
  leadCta.focus({preventScroll:true});
});
leadCta.addEventListener('click',() => { select('#topic').value = 'AI integration'; });
chooseInquiry(3);
