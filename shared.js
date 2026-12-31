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

// Each Page posts to its own Worker path. Turnstile supplies a single-use token.
document.querySelectorAll('form.compose[method="post"]').forEach(form => {
  const note = form.elements.message;
  const button = form.querySelector('button[type=submit]');
  const feedback = form.querySelector('[role=status]');
  const widget = form.querySelector('.cf-turnstile');
  const fallback = 'You can also email inquiries@gametraillabs.com.';
  function report(state, text) {
    feedback.dataset.state = state;
    feedback.textContent = text;
  }
  if (!widget || new URL(form.action).hostname.endsWith('.invalid')) {
    report('error', 'This form is unavailable. ' + fallback);
    return;
  }
  button.disabled = false;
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
    const data = new URLSearchParams(new FormData(form));
    if (!data.get('cf-turnstile-response')) {
      report('error', 'Please complete the spam check first. ' + fallback);
      return;
    }
    data.set('message', note.value.trim());
    const fields = [form.elements.email, note, form.elements.project_type, button,
      form.querySelector('#include-estimate')].filter(Boolean);
    fields.forEach(field => { field.disabled = true; });
    report('sending', 'Sending your message…');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(form.action, {
        method: 'POST', body: data, credentials: 'omit', redirect: 'error',
        referrerPolicy: 'no-referrer', signal: controller.signal
      });
      const result = await response.json();
      if (!response.ok || result.success !== true) {
        const errors = {
          400: 'Check your email and message, then try again.',
          403: 'Please complete the new spam check and try again.',
          429: 'Please wait one minute before trying again.'
        };
        report('error', (errors[response.status] || 'We couldn’t send your message. Please try again.') + ' ' + fallback);
        return;
      }
      form.reset();
      report('sent', 'Thanks! Your message was submitted. We’ll reply by email.');
    } catch {
      report('error', 'We couldn’t confirm delivery. Your message is still here. ' + fallback);
    } finally {
      clearTimeout(timer);
      fields.forEach(field => { field.disabled = false; });
      window.turnstile?.reset(widget);
    }
  });
});
