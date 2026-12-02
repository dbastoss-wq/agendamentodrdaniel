// Painel de pré-consultas — API protegida. Token Netlify nunca vai ao navegador.
const crypto = require('crypto');
const FORMS = { 'pre-consulta': '6ae4a9f6af5b50b7e83d6b60', 'agendamento': '6adf7da055781eb60412b786' };
const SESSION_TTL = 30 * 60; // 30 min
const fails = new Map(); // por IP (memória da instância)
const H = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0', 'Pragma': 'no-cache', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' };
const json = (s, b, extra = {}) => ({ statusCode: s, headers: { ...H, ...extra }, body: JSON.stringify(b) });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const b64u = b => Buffer.from(b).toString('base64url');
function sign(payload) { const s = process.env.PAINEL_SESSION_SECRET; const p = b64u(JSON.stringify(payload)); return p + '.' + crypto.createHmac('sha256', s).update(p).digest('base64url'); }
function verify(tok) {
  const s = process.env.PAINEL_SESSION_SECRET; if (!s || !tok) return null;
  const [p, sig] = tok.split('.'); if (!p || !sig) return null;
  const exp = crypto.createHmac('sha256', s).update(p).digest();
  let got; try { got = Buffer.from(sig, 'base64url'); } catch { return null; }
  if (got.length !== exp.length || !crypto.timingSafeEqual(got, exp)) return null;
  try { const d = JSON.parse(Buffer.from(p, 'base64url').toString()); return d.exp > Date.now() / 1000 ? d : null; } catch { return null; }
}
function cookie(ev) { const c = (ev.headers.cookie || ev.headers.Cookie || '').split(/;\s*/).find(x => x.startsWith('painel_sess=')); return c ? c.slice(12) : null; }
function pwOk(given) {
  const real = process.env.PAINEL_PASSWORD || ''; if (!real) return false;
  const a = crypto.createHash('sha256').update(String(given || '')).digest();
  const b = crypto.createHash('sha256').update(real).digest();
  return crypto.timingSafeEqual(a, b);
}
async function nf(path, raw) {
  const t = process.env.NETLIFY_API_TOKEN; if (!t) { const e = new Error('NETLIFY_API_TOKEN ausente'); e.code = 503; throw e; }
  const r = await fetch('https://api.netlify.com/api/v1' + path, { headers: { Authorization: 'Bearer ' + t } });
  if (!r.ok) { const e = new Error('Netlify API ' + r.status); e.code = 502; throw e; }
  return raw ? r : r.json();
}
exports.handler = async (ev) => {
  const q = ev.queryStringParameters || {}; const action = q.action || '';
  const ip = ev.headers['x-nf-client-connection-ip'] || ev.headers['x-forwarded-for'] || 'x';
  if (action === 'login') {
    if (ev.httpMethod !== 'POST') return json(405, { error: 'método' });
    const f = fails.get(ip) || { n: 0, t: 0 };
    if (f.n >= 5 && Date.now() - f.t < 15 * 60e3) { await sleep(1500); return json(429, { error: 'Muitas tentativas. Aguarde 15 minutos.' }); }
    let pw = ''; try { pw = JSON.parse(ev.body || '{}').senha; } catch {}
    if (!process.env.PAINEL_SESSION_SECRET || !process.env.PAINEL_PASSWORD) return json(503, { error: 'Painel não configurado.' });
    if (!pwOk(pw)) { fails.set(ip, { n: f.n + 1, t: Date.now() }); await sleep(1200 + Math.min(f.n, 5) * 600); return json(401, { error: 'Senha incorreta.' }); }
    fails.delete(ip);
    const tok = sign({ exp: Math.floor(Date.now() / 1000) + SESSION_TTL, n: crypto.randomBytes(8).toString('hex') });
    return json(200, { ok: true }, { 'Set-Cookie': `painel_sess=${tok}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${SESSION_TTL}` });
  }
  if (action === 'logout') return json(200, { ok: true }, { 'Set-Cookie': 'painel_sess=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });
  if (!verify(cookie(ev))) return json(401, { error: 'Não autenticado.' });
  try {
    if (action === 'list') {
      const form = FORMS[q.form] ? q.form : 'pre-consulta';
      const subs = await nf(`/forms/${FORMS[form]}/submissions?per_page=100`);
      const items = subs.map(s => ({ id: s.id, created_at: s.created_at, data: s.data || {} }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      return json(200, { form, items });
    }
    if (action === 'file') { // q.id submissão, q.field
      if (!/^[a-f0-9]{24}$/.test(q.id || '') || !/^[a-z_]{1,40}$/.test(q.field || '')) return json(400, { error: 'parâmetros' });
      const s = await nf(`/submissions/${q.id}`); const v = (s.data || {})[q.field];
      const url = v && (v.url || (typeof v === 'string' && v.startsWith('https://') ? v : null));
      if (!url) return json(404, { error: 'sem anexo' });
      const r = await fetch(url); if (!r.ok) return json(502, { error: 'arquivo indisponível' });
      const ct = r.headers.get('content-type') || 'application/octet-stream';
      if (!/^(application\/pdf|image\/(jpeg|png|webp|heic|heif))/.test(ct)) return json(415, { error: 'tipo não permitido' });
      const buf = Buffer.from(await r.arrayBuffer());
      return { statusCode: 200, isBase64Encoded: true, body: buf.toString('base64'), headers: { 'Content-Type': ct, 'Cache-Control': 'no-store', 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff' } };
    }
    return json(400, { error: 'ação desconhecida' });
  } catch (e) { return json(e.code || 500, { error: e.message }); }
};
