// Quadro compartilhado: desenhe no celular, veja no PC (mesma rede Wi-Fi).
// Uso: node server.js   -> abra http://SEU_IP:3000 no celular e no PC
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), crypto = require('crypto');
const PORT = process.env.PORT || 3000;
const SAVE = path.join(__dirname, 'quadro.json');
let ops = [];            // histórico de operações (para quem entra depois)
try { ops = JSON.parse(fs.readFileSync(SAVE, 'utf8')); } catch {}
let dirty = false;       // salva o quadro em disco (sobrevive a reiniciar o servidor)
setInterval(() => { if (dirty) { dirty = false; fs.writeFile(SAVE, JSON.stringify(ops), () => {}); } }, 2000);
const clients = new Set();

// ---- PIN de acesso ----
// O PC (localhost) entra direto. Outros aparelhos digitam o PIN uma vez e ficam
// lembrados por um cookie. O PIN fica em pin.txt (apague o arquivo para gerar outro)
// ou pode ser definido pela variável LOUSA_PIN.
const PIN_FILE = path.join(__dirname, 'pin.txt');
let PIN = process.env.LOUSA_PIN;
if (!PIN) {
  try { PIN = fs.readFileSync(PIN_FILE, 'utf8').trim(); } catch {}
  if (!PIN) { PIN = String(crypto.randomInt(100000, 1000000)); fs.writeFileSync(PIN_FILE, PIN); }
}
const TOKEN = crypto.createHash('sha256').update('lousa:' + PIN).digest('hex');
const sha = s => crypto.createHash('sha256').update(s).digest();
const isLocal = req => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress);
function authed(req) {
  if (isLocal(req)) return true;
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)lousa=([a-f0-9]{64})/);
  return !!m && crypto.timingSafeEqual(sha(m[1]), sha(TOKEN));
}
const fails = new Map(); // ip -> { n, until }: bloqueia 1 minuto após 5 erros
function loginPage(res, msg = '') {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><html lang="pt-br"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Lousa</title>
<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#f4f4f4;font-family:sans-serif}
form{background:#fff;padding:28px;border-radius:14px;box-shadow:0 2px 16px #0002;text-align:center;width:260px}
input{font-size:28px;letter-spacing:8px;text-align:center;width:100%;box-sizing:border-box;padding:10px;border:2px solid #ccc;border-radius:8px}
button{margin-top:14px;width:100%;padding:12px;font-size:17px;border:0;border-radius:8px;background:#1e88e5;color:#fff}
p{color:#666;font-size:14px}.e{color:#e53935}</style></head><body>
<form method="post" action="/login"><h2>Lousa</h2><p>Digite o PIN que aparece na janela do servidor no PC.</p>
<input name="pin" inputmode="numeric" autocomplete="off" autofocus><button>Entrar</button>
<p class="e">${msg}</p></form></body></html>`);
}

function broadcast(op) {
  const msg = `data: ${JSON.stringify(op)}\n\n`;
  for (const c of clients) c.write(msg);
}

http.createServer((req, res) => {
  if (req.url === '/login' && req.method === 'POST') {
    const ip = req.socket.remoteAddress, f = fails.get(ip) || { n: 0, until: 0 };
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1000) req.destroy(); });
    req.on('end', () => {
      if (Date.now() < f.until) return loginPage(res, 'Muitas tentativas. Espere 1 minuto.');
      const pin = (new URLSearchParams(body).get('pin') || '').trim();
      if (crypto.timingSafeEqual(sha(pin), sha(PIN))) {
        fails.delete(ip);
        res.writeHead(303, { Location: '/', 'Set-Cookie': `lousa=${TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000` });
        return res.end();
      }
      if (++f.n >= 5) { f.n = 0; f.until = Date.now() + 60000; }
      fails.set(ip, f);
      loginPage(res, f.until > Date.now() ? 'Muitas tentativas. Espere 1 minuto.' : 'PIN incorreto.');
    });
    return;
  }
  if (!authed(req)) {
    if (req.url === '/stream' || req.url === '/op') { res.writeHead(401); return res.end(); }
    return loginPage(res);
  }
  if (req.url === '/stream') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write(`data: ${JSON.stringify({ t: 'init', ops })}\n\n`);
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  if (req.url === '/op' && req.method === 'POST') {
    let body = '';
    req.on('data', d => body += d);
    req.on('end', () => {
      try {
        const list = JSON.parse(body);
        for (const op of list) {
          if (op.t === 'view' || op.t === 'page') {} // só repassa, não guarda
          else if (op.t === 'delpage') {
            const pg = o => o.p || 0, i = ops.findIndex(o => o.t === 'newpage');
            if (i >= 0) {
              ops.splice(i, 1);
              ops = ops.filter(o => o.t === 'newpage' || pg(o) !== op.p).map(o => pg(o) > op.p ? { ...o, p: pg(o) - 1 } : o);
            } else continue;
          }
          else if (op.t === 'clear') ops = ops.filter(o => o.t === 'newpage' || (o.p || 0) !== (op.p || 0));
          else if (op.t === 'move') {
            const it = ops.find(o => (o.t === 'img' || o.t === 'text') && o.sid === op.sid);
            if (it) for (const k of ['x', 'y', 'w', 'h', 'size']) if (op[k] !== undefined) it[k] = op[k];
          }
          else if (op.t === 'undo') ops = ops.filter(o => o.sid !== op.sid);
          else ops.push(op);
          if (op.t !== 'view' && op.t !== 'page') dirty = true;
          broadcast(op);
        }
      } catch {}
      res.end('ok');
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  fs.createReadStream(path.join(__dirname, 'index.html')).pipe(res);
}).listen(PORT, '0.0.0.0', () => {
  console.log('\n  Quadro rodando! Deixe esta janela aberta.\n');
  console.log('  No CELULAR (mesmo Wi-Fi), abra:');
  for (const n of Object.values(os.networkInterfaces()).flat())
    if (n.family === 'IPv4' && !n.internal) console.log(`  http://${n.address}:${PORT}`);
  console.log(`\n  PIN de acesso: ${PIN}`);
  console.log('  (o PC entra direto; para trocar o PIN, apague o arquivo pin.txt)\n');
});
// keep-alive para conexões SSE
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000);
