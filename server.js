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
const qr = require('./qr');
const MEDIA = path.join(__dirname, 'media');
const MAX_VIDEO = 1024 * 1024 * 1024; // 1 GB
const VIDEO_TYPES = { mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', ogv: 'video/ogg' };

// endereços desta máquina na rede local (ignora placas virtuais: VirtualBox, WSL, Hyper-V...)
function lanUrls() {
  const list = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces())) {
    if (/virtual|vmware|vbox|vethernet|wsl|hyper-v|docker|loopback/i.test(name)) continue;
    for (const n of addrs) if (n.family === 'IPv4' && !n.internal && !n.address.startsWith('169.254.')) list.push(`http://${n.address}:${PORT}`);
  }
  // 192.168.56.x costuma ser a rede interna do VirtualBox: deixa por último
  return list.sort((a, b) => a.includes('//192.168.56.') - b.includes('//192.168.56.'));
}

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
  const tryPin = pin => {
    const ip = req.socket.remoteAddress, f = fails.get(ip) || { n: 0, until: 0 };
    if (Date.now() < f.until) return loginPage(res, 'Muitas tentativas. Espere 1 minuto.');
    if (crypto.timingSafeEqual(sha(pin.trim()), sha(PIN))) {
      fails.delete(ip);
      res.writeHead(303, { Location: '/', 'Set-Cookie': `lousa=${TOKEN}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000` });
      return res.end();
    }
    if (++f.n >= 5) { f.n = 0; f.until = Date.now() + 60000; }
    fails.set(ip, f);
    loginPage(res, f.until > Date.now() ? 'Muitas tentativas. Espere 1 minuto.' : 'PIN incorreto.');
  };
  if (req.url === '/login' && req.method === 'POST') {
    let body = '';
    req.on('data', d => { body += d; if (body.length > 1000) req.destroy(); });
    req.on('end', () => tryPin(new URLSearchParams(body).get('pin') || ''));
    return;
  }
  // QR code: http://IP:PORTA/?pin=123456 entra direto
  const qpin = new URL(req.url, 'http://x').searchParams.get('pin');
  if (qpin !== null && req.method === 'GET') {
    if (authed(req)) { res.writeHead(303, { Location: '/' }); return res.end(); }
    return tryPin(qpin);
  }
  // dados do QR para o botão "conectar celular" (só no PC)
  if (req.url === '/connect') {
    if (!isLocal(req)) { res.writeHead(403); return res.end(); }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ pin: PIN, links: lanUrls().map(url => ({ url, qr: qr.encode(url + '/?pin=' + PIN).map(r => r.map(Number).join('')) })) }));
  }
  if (!authed(req)) {
    if (req.url !== '/' && !req.url.startsWith('/?')) { res.writeHead(401); return res.end(); }
    return loginPage(res);
  }
  // envio de vídeo: o arquivo vai direto para a pasta media/
  if (req.url.startsWith('/upload') && req.method === 'POST') {
    const ext = (new URL(req.url, 'http://x').searchParams.get('ext') || '').toLowerCase();
    if (!VIDEO_TYPES[ext]) { res.writeHead(415); return res.end('formato não suportado'); }
    fs.mkdirSync(MEDIA, { recursive: true });
    const name = crypto.randomBytes(8).toString('hex') + '.' + ext, file = path.join(MEDIA, name);
    const out = fs.createWriteStream(file);
    let size = 0;
    req.on('data', d => { size += d.length; if (size > MAX_VIDEO) { req.destroy(); out.destroy(); fs.rm(file, () => {}); } });
    req.pipe(out);
    out.on('finish', () => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ src: '/media/' + name })); });
    out.on('error', () => { res.writeHead(500); res.end(); });
    return;
  }
  // vídeos enviados, com suporte a Range (necessário para avançar/voltar e para o iPhone)
  const mm = req.url.match(/^\/media\/([a-f0-9]{16}\.([a-z0-9]+))$/);
  if (mm) {
    const file = path.join(MEDIA, mm[1]);
    fs.stat(file, (err, st) => {
      if (err) { res.writeHead(404); return res.end(); }
      const type = VIDEO_TYPES[mm[2]] || 'application/octet-stream';
      const r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (!r) {
        res.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
        return fs.createReadStream(file).pipe(res);
      }
      let start = r[1] ? +r[1] : st.size - +r[2], end = r[1] && r[2] ? +r[2] : st.size - 1;
      if (start >= st.size || start > end) { res.writeHead(416, { 'Content-Range': `bytes */${st.size}` }); return res.end(); }
      end = Math.min(end, st.size - 1);
      res.writeHead(206, { 'Content-Type': type, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${st.size}` });
      fs.createReadStream(file, { start, end }).pipe(res);
    });
    return;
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
          if (op.t === 'view' || op.t === 'page' || op.t === 'vplay') {} // só repassa, não guarda
          else if (op.t === 'delpage') {
            const pg = o => o.p || 0, i = ops.findIndex(o => o.t === 'newpage');
            if (i >= 0) {
              ops.splice(i, 1);
              ops = ops.filter(o => o.t === 'newpage' || pg(o) !== op.p).map(o => pg(o) > op.p ? { ...o, p: pg(o) - 1 } : o);
            } else continue;
          }
          else if (op.t === 'clear') ops = ops.filter(o => o.t === 'newpage' || (o.p || 0) !== (op.p || 0));
          else if (op.t === 'move') {
            const it = ops.find(o => (o.t === 'img' || o.t === 'video' || o.t === 'text') && o.sid === op.sid);
            if (it) for (const k of ['x', 'y', 'w', 'h', 'size']) if (op[k] !== undefined) it[k] = op[k];
          }
          else if (op.t === 'undo') ops = ops.filter(o => o.sid !== op.sid);
          else ops.push(op);
          if (op.t !== 'view' && op.t !== 'page' && op.t !== 'vplay') dirty = true;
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
  const urls = lanUrls();
  if (urls.length) {
    console.log('  No CELULAR (mesmo Wi-Fi), aponte a câmera para o QR code:\n');
    console.log(qr.toTerminal(qr.encode(urls[0] + '/?pin=' + PIN)));
    console.log('  ou abra:');
  } else console.log('  Nenhuma rede encontrada. Conecte o PC ao Wi-Fi/cabo e reinicie.');
  for (const u of urls) console.log(`  ${u}`);
  console.log(`\n  PIN de acesso: ${PIN}`);
  console.log('  (o PC entra direto; para trocar o PIN, apague o arquivo pin.txt)\n');
});
// keep-alive para conexões SSE
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000);
