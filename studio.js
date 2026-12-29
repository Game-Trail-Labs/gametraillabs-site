'use strict';

// Keep bookmarks to the former homepage sections working after the page split.
function followOldLinks() {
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
    '#demo', 'Try the inquiry demo'
  ],
  auto: [
    'We map the steps in a recurring process, set up rules for routine work and send exceptions to the right person.',
    'When a new hire accepts an offer, create a checklist, notify IT about equipment and remind the manager about any unfinished steps.',
    '#pricing', 'Try supplier pricing'
  ],
  apps: [
    'We design and build web and iOS apps for employees and customers. We start with the task people need to finish, then design the screens and data around it.',
    'An installation team can capture site photos and measurements on a phone, then share an estimate through a customer portal.'
  ],
  data: [
    'We combine records from separate tools, check for duplicates and agree on what each metric means. Your team can trace the numbers back to the underlying records.',
    'An agency dashboard links ad campaigns to invoices and payments so account managers can explain the difference between sales and cash collected.',
    select('#agencies') ? '#agencies' : 'agencies.html', 'Explore the agency review'
  ],
  systems: [
    'We connect business software through APIs and data imports. We define which system owns each field and flag failed updates for review.',
    'When a salesperson confirms an order, reserve the items in inventory, create a draft invoice and return the order status to the sales team.'
  ],
  agents: [
    'We build AI agents that work through several steps across your tools. You decide what they can access, which actions they can take and when they must ask for approval.',
    'An agent checks for delayed shipments, looks up affected orders and delivery commitments, then prepares a list of customers to contact and drafts an update for each one.'
  ]
};
const dialog = select('dialog');
document.querySelectorAll('.card').forEach(card => {
  card.addEventListener('click', () => {
    const [copy, example, link, label] = solutions[card.dataset.info];
    select('#info-title').textContent = card.querySelector('strong').textContent;
    select('#info-copy').textContent = copy;
    select('#service-example').textContent = example;
    const demo = select('#example-link');
    demo.hidden = !link;
    if (link) {
      demo.href = link;
      demo.textContent = label;
    }
    dialog.showModal();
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
  select('#format').textContent = 'Use one code and a dollar price per line. ' + [
    'Try changing $104 to $84 or replacing HX-99 with PL-08.',
    'Try replacing the last line with “CB-10 is now $17.”',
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

// Both demos stay mounted so switching examples never loses work in the other demo.
function showDemo() {
  const isPricing = location.hash === '#pricing';
  if (!isPricing && location.hash && location.hash !== '#demo') return;
  select('#intake').hidden = isPricing;
  select('#price-demo').hidden = !isPricing;
  select('#demo').setAttribute('aria-labelledby', isPricing ? 'demo-title' : 'lead-title');
  for (const link of document.querySelectorAll('.switcher a')) {
    if (link.hash === (isPricing ? '#pricing' : '#demo')) link.setAttribute('aria-current','true');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange',showDemo);
showDemo();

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
select('#lead-reset').addEventListener('click',() => chooseInquiry(0));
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
chooseInquiry(0);
