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

// The form action also works without JavaScript. Only enhance forms with a POST target.
document.querySelectorAll('form.compose[method="post"]').forEach(form => {
  const note = form.elements.message;
  const button = form.querySelector('button[type=submit]');
  const feedback = form.querySelector('[role=status]');
  const endpoint = new URL(form.action);
  endpoint.pathname = '/ajax' + endpoint.pathname;

  function report(state, text) {
    feedback.dataset.state = state;
    feedback.textContent = text;
  }

  form.addEventListener('input', () => {
    note.setCustomValidity('');
    if (!button.disabled) report('', '');
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled || form.elements._honey.value) return;
    if (!note.value.trim()) {
      note.setCustomValidity('Please enter a message.');
      note.reportValidity();
      return;
    }
    const data = new FormData(form);
    data.set('message', note.value.trim());
    const fields = [form.elements.email, note, form.elements.project_type, button].filter(Boolean);
    fields.forEach(field => { field.disabled = true; });
    report('sending', 'Sending your message…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {Accept: 'application/json'},
        body: data,
        credentials: 'omit',
        signal: controller.signal
      });
      const result = await response.json();
      // FormSubmit may send string booleans. Never treat "false" or activation as success.
      if (!response.ok || ![true,'true'].includes(result.success) ||
          /activat|confirm your email/i.test(result.message || '')) {
        report('error', 'We couldn’t send your message. Try again or email inquiries@gametraillabs.com directly.');
        return;
      }
      form.reset();
      report('sent', 'Thanks! Your message was submitted. We’ll reply by email.');
    } catch {
      report('error', 'We couldn’t confirm delivery. Your message is still here. You can also email inquiries@gametraillabs.com.');
    } finally {
      clearTimeout(timer);
      fields.forEach(field => { field.disabled = false; });
    }
  });
});
