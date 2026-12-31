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
  if (!value || value.length > 254 || /[\s\x00-\x1f\x7f]/.test(value)) return false;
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
    if (!ip || !env.TURNSTILE_SECRET || !mailbox(env.CONTACT_TO)) return reply(503);
    try {
      if (!(await env.CONTACT_LIMIT.limit({key: 'gtl-contact:' + ip})).success) {
        headers['Retry-After'] = '60';
        return reply(429);
      }
      const body = await readBody(request);
      if (body === null) return reply(413);
      const input = parse(body, form.action);
      if (!input) return reply(400);
      const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(7000),
        body: new URLSearchParams({secret: env.TURNSTILE_SECRET, response: input.token, remoteip: ip})
      });
      if (!check.ok) return reply(503);
      const result = await check.json();
      if (result.success !== true || result.hostname !== new URL(origin).hostname ||
          result.action !== form.action) return reply(403);
      const text = ['Reply email: ' + input.email];
      if (input.topic) text.push('Project type: ' + input.topic);
      if (input.estimate) text.push('Visitor estimate: ' + input.estimate);
      text.push('', 'Message:', input.message);
      const sent = await env.CONTACT_EMAIL.send({
        from: sender, to: env.CONTACT_TO, replyTo: input.email,
        subject: form.subject, text: text.join('\n')
      });
      return reply(sent?.messageId ? 200 : 502);
    } catch {
      // Never log visitor content, tokens, addresses or raw provider errors.
      return reply(503);
    }
  }
};
