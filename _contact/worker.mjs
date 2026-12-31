// One public Worker, two form actions. No visitor-controlled routing or subjects.
const origins = new Set(['https://gametraillabs.com', 'https://www.gametraillabs.com']);
const forms = new Map([
  ['/contact/project', { action: 'project', subject: 'Game Trail Labs | Project inquiry' }],
  ['/contact/agency', { action: 'agency', subject: 'Game Trail Labs | Agency report check' }]
]);
const topics = new Set(['Not sure yet', 'AI integration', 'Workflow automation',
  'Custom software & apps', 'Data & analytics', 'Systems integration', 'AI agents', 'Other inquiry']);
const tokenField = 'cf-turnstile-response';
const maxBytes = 16384;
const sender = 'inquiries@gametraillabs.com';

function mailbox(value) {
  if (typeof value !== 'string' || !value || value.length > 254 || /[\s\x00-\x1f\x7f]/.test(value)) return false;
  const [local, domain, extra] = value.split('@');
  if (extra !== undefined || !local || local.length > 64 || !domain) return false;
  return local.split('.').every(part => /^[A-Za-z0-9!#$%&'*+/=?^_{}|~-]+$/.test(part)) &&
    domain.includes('.') && domain.split('.').every(label =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

// Check the actual byte count even for chunked submissions.
async function readBody(request) {
  if (!request.body) return '';
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBytes);
  let length = 0;
  while (true) {
    const {done, value} = await reader.read();
    if (done) break;
    if (value.byteLength + length > maxBytes) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, length);
    length += value.length;
  }
  return new TextDecoder().decode(bytes.subarray(0, length));
}

function parse(body, action) {
  const allowed = new Set(['email', 'message', '_honey', tokenField]);
  if (action === 'project') {
    allowed.add('project_type');
    allowed.add('estimate');
  }
  const fields = new URLSearchParams(body);
  for (const key of fields.keys()) if (!allowed.delete(key)) return null;
  const email = fields.get('email');
  const message = (fields.get('message') || '').trim();
  const token = fields.get(tokenField);
  const topic = fields.get('project_type');
  const estimate = fields.get('estimate');
  if (fields.get('_honey') || !mailbox(email) || !message || message.length > 850 ||
      /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(message) ||
      !token || token.length > 2048 || /[^\x21-\x7e]/.test(token) ||
      (action === 'project' && !topics.has(topic)) ||
      (estimate !== null && (!estimate.trim() || estimate.length > 600 || /[\x00-\x1f\x7f]/.test(estimate)))) return null;
  return {email, message, token, topic, estimate};
}

// Only fixed labels may reach a live tail. Never log the request, provider
// message, verification response, email addresses, visitor IP or secrets.
const sendErrors = new Set([
  'E_VALIDATION_ERROR', 'E_FIELD_MISSING', 'E_SENDER_NOT_VERIFIED',
  'E_SENDER_DOMAIN_NOT_AVAILABLE', 'E_SENDER_DOMAIN_NOT_CONFIGURED',
  'E_EMAIL_SENDING_NOT_READY', 'E_RECIPIENT_NOT_ALLOWED', 'E_RECIPIENT_PLAN_RESTRICTED',
  'E_RECIPIENT_SUPPRESSED', 'E_ACCOUNT_SUSPENDED', 'E_CONTENT_TOO_LARGE',
  'E_DELIVERY_FAILED', 'E_RATE_LIMIT_EXCEEDED', 'E_DAILY_LIMIT_EXCEEDED',
  'E_INTERNAL_SERVER_ERROR', 'E_HEADER_NOT_ALLOWED', 'E_HEADER_USE_API_FIELD',
  'E_HEADER_VALUE_INVALID', 'E_HEADER_VALUE_TOO_LONG', 'E_HEADER_NAME_INVALID'
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const form = forms.get(url.pathname);
    const origin = request.headers.get('Origin');
    const headers = {'Cache-Control': 'no-store', 'Vary': 'Origin', 'X-Content-Type-Options': 'nosniff'};
    const reply = (status) => Response.json({success: status === 200}, {status, headers});
    if (!form || url.search) return reply(404);
    if (!origins.has(origin)) return reply(403);
    headers['Access-Control-Allow-Origin'] = origin;
    if (request.method !== 'POST') {
      headers.Allow = 'POST';
      return reply(405);
    }
    if (!/^application\/x-www-form-urlencoded(?:;\s*charset=utf-8)?$/i.test(request.headers.get('Content-Type') || '')) return reply(415);
    if (Number(request.headers.get('Content-Length')) > maxBytes) return reply(413);
    const ip = request.headers.get('CF-Connecting-IP');
    function fail(stage, reason, status = 503) {
      console.error('gtl-contact', form.action, stage, reason);
      return reply(status);
    }
    if (!ip) return fail('config', 'client-ip');
    if (typeof env.TURNSTILE_SECRET !== 'string' || !env.TURNSTILE_SECRET.trim())
      return fail('config', 'turnstile-secret');
    if (!mailbox(env.CONTACT_TO)) return fail('config', 'recipient');
    if (typeof env.CONTACT_LIMIT?.limit !== 'function') return fail('config', 'rate-binding');
    if (typeof env.CONTACT_EMAIL?.send !== 'function') return fail('config', 'email-binding');
    let stage = 'rate-limit';
    try {
      if (!(await env.CONTACT_LIMIT.limit({key: 'gtl-contact:' + ip})).success) {
        headers['Retry-After'] = '60';
        return reply(429);
      }
      stage = 'request';
      const body = await readBody(request);
      if (body === null) return reply(413);
      const input = parse(body, form.action);
      if (!input) return reply(400);
      stage = 'siteverify';
      const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(7000),
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({secret: env.TURNSTILE_SECRET.trim(), response: input.token, remoteip: ip})
      });
      if (!check.ok) return fail(stage, 'upstream-http');
      const result = await check.json();
      const codes = Array.isArray(result?.['error-codes']) ? result['error-codes'] : [];
      if (codes.includes('invalid-input-secret') || codes.includes('missing-input-secret'))
        return fail(stage, 'secret-rejected');
      if (codes.includes('internal-error')) return fail(stage, 'upstream-error');
      if (result?.success !== true) return reply(403);
      if (result.hostname !== new URL(origin).hostname) return fail(stage, 'hostname', 403);
      if (result.action !== form.action) return fail(stage, 'action', 403);
      stage = 'email';
      const text = ['Reply email: ' + input.email];
      if (input.topic) text.push('Project type: ' + input.topic);
      if (input.estimate) text.push('Visitor estimate: ' + input.estimate);
      text.push('', 'Message:', input.message);
      const sent = await env.CONTACT_EMAIL.send({
        from: sender, to: env.CONTACT_TO, replyTo: input.email,
        subject: form.subject, text: text.join('\n')
      });
      if (!sent?.messageId) return fail(stage, 'no-confirmation', 502);
      return reply(200);
    } catch (error) {
      if (stage === 'email' && sendErrors.has(error?.code)) return fail(stage, error.code);
      if (error?.name === 'TimeoutError') return fail(stage, 'timeout');
      return fail(stage, error instanceof TypeError ? 'type-error' : 'exception');
    }
  }
};
