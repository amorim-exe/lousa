// Quadro compartilhado: desenhe no celular, veja no PC (mesma rede Wi-Fi).
// Uso: node server.js   -> abra http://SEU_IP:3000 no celular e no PC
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const PORT = process.env.PORT || 3000;
const SAVE = path.join(__dirname, 'quadro.json');
let ops = [];            // histórico de operações (para quem entra depois)
try { ops = JSON.parse(fs.readFileSync(SAVE, 'utf8')); } catch {}
let dirty = false;       // salva o quadro em disco (sobrevive a reiniciar o servidor)
setInterval(() => { if (dirty) { dirty = false; fs.writeFile(SAVE, JSON.stringify(ops), () => {}); } }, 2000);
const clients = new Set();

function broadcast(op) {
  const msg = `data: ${JSON.stringify(op)}\n\n`;
  for (const c of clients) c.write(msg);
}

http.createServer((req, res) => {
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
});
// keep-alive para conexões SSE
setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 20000);
