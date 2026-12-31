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
  const {contact_name: name, phone, company} = form.elements;
  const remaining = form.querySelector('.remaining');
  // Keep the Worker's strict request schema. Contact details belong in the
  // plain-text body only. Leave the visitor's editable draft untouched.
  function inquiry() {
    const lines = ['Name: ' + name.value.trim()];
    if (phone.value.trim()) lines.push('Phone: ' + phone.value.trim());
    if (company.value.trim()) lines.push('Company: ' + company.value.trim());
    return lines.join('\n') + '\n\n' + note.value.trim();
  }
  function updateBudget() {
    const left = note.maxLength - inquiry().length;
    remaining.hidden = left > 100;
    remaining.classList.toggle('over', left < 0);
    remaining.textContent = left < 0 ? 'Please shorten your message by ' + (-left) +
      (left === -1 ? ' character.' : ' characters.') : left + (left === 1 ? ' character left' : ' characters left');
    note.setCustomValidity(left < 0 ? remaining.textContent : '');
    return left >= 0;
  }
  const button = form.querySelector('button[type=submit]');
  // Verification help has a separate, normally hidden status region.
  const feedback = form.querySelector('.feedback');
  const direct = form.querySelector('.send-fallback');
  const label = button.querySelector('span');
  const widget = form.querySelector('.cf-turnstile');
  function report(state, text) {
    feedback.dataset.state = state;
    feedback.textContent = text;
    direct.hidden = state !== 'error';
    label.textContent = state === 'sending' ? 'Sending…' : state === 'sent' ? 'Message sent' : 'Send message';
    if (state === 'sent' || state === 'error') {
      (direct.hidden ? feedback : direct).scrollIntoView({block:'nearest'});
    }
  }
  if (!widget || new URL(form.action).hostname.endsWith('.invalid')) {
    report('error', 'This form is unavailable.');
    return;
  }
  // The deferred widget script runs after this one. Allow narrow phones to fit the check.
  if (widget.clientWidth > 0 && widget.clientWidth < 300) widget.dataset.size = 'compact';
  // Each page has one contact form. Never store a token or retry a submission automatically.
  const help = form.querySelector('.verification-help');
  const retry = help.querySelector('button');
  const helpText = help.querySelector('p');
  function offerRetry(text) {
    helpText.textContent = text;
    help.hidden = false;
  }
  window.verificationError = code => {
    const ref = /^\d{6}$/.test(String(code)) ? ' (code ' + code + ')' : '';
    offerRetry('Verification failed' + ref + '. Your draft is still here. Try again or open this page in Safari or Chrome.');
    return true;
  };
  window.verificationTimeout = () => offerRetry('Verification timed out. Try again without leaving the page.');
  window.verificationReady = () => {
    help.hidden = true;
    if (feedback.dataset.state === 'verification') report('ready', 'Verification complete. Tap Send message again to send your draft.');
  };
  retry.addEventListener('click', () => {
    if (!window.turnstile) {
      offerRetry('The spam check didn’t load. Open this page in Safari or Chrome, or email us directly.');
      return;
    }
    help.hidden = true;
    report('', '');
    window.turnstile.reset(widget);
  });
  button.disabled = false;
  form.addEventListener('input', event => {
    if (event.target.type === 'hidden') return;
    name.setCustomValidity('');
    phone.setCustomValidity('');
    updateBudget();
    if (!button.disabled) report('', '');
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    if (form.elements._honey.value) {
      report('error', 'Your message wasn’t sent. Please email us directly.');
      return;
    }
    if (!name.value.trim()) {
      name.setCustomValidity('Please enter your name.');
      name.reportValidity();
      return;
    }
    const number = phone.value.trim();
    if (number && number.replace(/\D/g, '').length < 7) {
      phone.setCustomValidity('Enter a phone number with area code or leave this field blank.');
      phone.reportValidity();
      return;
    }
    if (!updateBudget()) {
      note.reportValidity();
      return;
    }
    if (!note.value.trim()) {
      note.setCustomValidity('Please enter a message.');
      note.reportValidity();
      return;
    }
    const data = new URLSearchParams(new FormData(form));
    if (!data.get('cf-turnstile-response')) {
      if (help.hidden) offerRetry('Please complete the spam check. If it won’t load, try again or email us directly.');
      return;
    }
    for (const key of ['contact_name', 'phone', 'company']) data.delete(key);
    data.set('message', inquiry());
    const fields = [name, phone, company, form.elements.email, note, form.elements.project_type, button,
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
      const result = response.ok ? await response.json() : null;
      if (!response.ok || result?.success !== true) {
        const errors = {
          400: 'Check your email and message, then try again.',
          403: 'Your message wasn’t sent. Please verify again. (Code 403)',
          429: 'Please wait one minute before trying again.',
          502: 'We couldn’t confirm your message was sent.',
          503: 'The contact service is temporarily unavailable.'
        };
        if (response.status === 403) {
          report('verification', errors[403]);
          offerRetry('Your draft is still here. If verification keeps failing, email us directly.');
          return;
        }
        const reason = errors[response.status] || 'We couldn’t confirm your message was sent.';
        const code = response.ok ? 'response' : response.status;
        report('error', reason + ' Your draft is still here. (Code ' + code + ')');
        return;
      }
      help.hidden = true;
      form.reset();
      remaining.hidden = true;
      report('sent', 'Thanks! Your message was submitted. We’ll reply by email.');
    } catch (error) {
      const code = controller.signal.aborted ? 'timeout' : error?.name === 'SyntaxError' ? 'response' : 'connection';
      report('error', 'We couldn’t confirm delivery. Your draft is still here. (Code ' + code + ')');
    } finally {
      clearTimeout(timer);
      fields.forEach(field => { field.disabled = false; });
      window.turnstile?.reset(widget);
    }
  });
});
