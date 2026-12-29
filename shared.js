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

document.querySelectorAll('[data-topic]').forEach(link => {
  link.addEventListener('click', () => { select('#topic').value = link.dataset.topic; });
});

// No lead storage or email API. The visitor reviews and sends the draft.
document.querySelectorAll('form.compose').forEach(form => {
  const note = form.querySelector('textarea');
  const feedback = form.querySelector('[role=status]');
  note.addEventListener('input', () => {
    note.setCustomValidity('');
    feedback.textContent = '';
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!note.value.trim()) {
      note.setCustomValidity('Please describe the project.');
      note.reportValidity();
      return;
    }
    const topic = form.querySelector('select')?.value || 'Agency report review';
    const subject = encodeURIComponent('Project inquiry — ' + topic);
    feedback.textContent = 'If your email app didn’t open, copy your message and email inquiries@gametraillabs.com. Nothing was sent from this page.';
    window.location.href = 'mailto:inquiries@gametraillabs.com?subject=' + subject + '&body=' + encodeURIComponent(note.value.trim());
  });
});
