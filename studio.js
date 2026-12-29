'use strict';

const select = selector => document.querySelector(selector);
const menu = select('.menu');
const nav = select('#nav');

function showMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  nav.classList.toggle('open', open);
}
menu.addEventListener('click', () => showMenu(!nav.classList.contains('open')));
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) showMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    showMenu(false);
    menu.focus();
  }
});
document.addEventListener('focusin', event => {
  if (!select('header').contains(event.target)) showMenu(false);
});
const sections = [...document.querySelectorAll('main > section')];
const navLinks = [...nav.querySelectorAll('a')];
function markSection() {
  let active = 'home';
  for (const section of sections) {
    if (section.getBoundingClientRect().top <= 120) active = section.id;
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
  apps: [
    'We design and build iOS apps, web applications, and internal tools. We start with the task people need to finish, then work through the screens and data that support it.',
    'A job intake tool that lets installers capture site photos, flag missing measurements, and prepare an estimate for approval.'
  ],
  auto: [
    'We integrate AI into your existing tools to read incoming requests, extract the details, and route work to the right person. Your team decides what needs approval.',
    'When a supplier emails a new price sheet, AI extracts item codes and prices from the PDF. Software checks them against your catalog and flags missing codes or unusual price changes before you approve the update.'
  ],
  data: [
    'We bring data from separate systems into a consistent report, identify duplicates, and flag records that need a second look.',
    'Compare lead sources with invoices and receipts so an agency can explain exactly why booked work and payments differ. Try the interactive revenue demo.'
  ]
};
const dialog = select('dialog');
document.querySelectorAll('.card').forEach(card => {
  card.addEventListener('click', () => {
    const [copy, example] = solutions[card.dataset.info];
    select('#info-title').textContent = card.querySelector('strong').textContent;
    select('#info-copy').textContent = copy;
    select('#example').textContent = example;
    const demo = select('#example-link');
    demo.hidden = card.dataset.info === 'apps';
    const ai = card.dataset.info === 'auto';
    demo.href = ai ? '#demo' : '#revenue';
    demo.textContent = ai ? 'Try the AI demo' : 'Try the revenue calculator';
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

const dollars = new Intl.NumberFormat('en-US', {style:'currency', currency:'USD', maximumFractionDigits:0});
const calculator = select('.calc');
function calculate() {
  const first = 9600;
  const later = 2800;
  const unpaid = select('#unpaid').valueAsNumber;
  const refunds = select('#refunds').valueAsNumber;
  const total = first + later;
  const net = total - unpaid - refunds;
  for (const [key, value] of Object.entries({unpaid, refunds})) {
    select('#' + key + '-out').value = dollars.format(value);
    select('#' + key).setAttribute('aria-valuetext', dollars.format(value));
  }
  select('#net').value = dollars.format(net);
  return [first, later, total, unpaid, refunds, net];
}
calculator.addEventListener('input', calculate);
calculator.addEventListener('reset', () => requestAnimationFrame(calculate));
calculate();
select('#download').addEventListener('click', () => {
  const header = 'Dataset,First invoices,Follow-on invoices,Total invoiced,Unpaid,Refunds,Net collected';
  const file = new Blob([header, '\r\nSample USD,', calculate().join(','), '\r\n'], {type:'text/csv;charset=utf-8'});
  const download = document.createElement('a');
  download.href = URL.createObjectURL(file);
  download.download = 'game-trail-labs-revenue-sample.csv';
  document.body.appendChild(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(download.href), 10000);
});

const description = select('#description');
description.addEventListener('input', () => description.setCustomValidity(''));
select('#project').addEventListener('submit', event => {
  event.preventDefault();
  const note = description.value.trim();
  if (!note) {
    description.setCustomValidity('Please describe your project.');
    description.reportValidity();
    return;
  }
  const subject = encodeURIComponent('Project inquiry — ' + select('#topic').value);
  select('#fallback').textContent = 'If your email app didn’t open, copy your message and email inquiries@gametraillabs.com. Nothing was sent from this page.';
  window.location.href = 'mailto:inquiries@gametraillabs.com?subject=' + subject + '&body=' + encodeURIComponent(note);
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
automate.addEventListener('click', () => { select('#topic').value = 'AI & automation'; });
loadSample(0);
