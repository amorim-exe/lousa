// Gerador de QR Code mínimo, sem dependências (modo byte, correção L, versões 1 a 5).
// Suficiente para endereços como http://192.168.0.10:3000/?pin=123456 (até 106 caracteres).
// Baseado no algoritmo descrito na ISO/IEC 18004 e na implementação de referência do Project Nayuki.

const DATA_BYTES = [0, 19, 34, 55, 80, 108]; // capacidade (codewords de dados) por versão, nível L
const EC_BYTES = [0, 7, 10, 15, 20, 26];     // codewords de correção por versão, nível L

function gfMul(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xff;
}

function rsDivisor(degree) {
  const r = new Array(degree).fill(0); r[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      r[j] = gfMul(r[j], root);
      if (j + 1 < degree) r[j] ^= r[j + 1];
    }
    root = gfMul(root, 2);
  }
  return r;
}

function rsRemainder(data, divisor) {
  const r = new Array(divisor.length).fill(0);
  for (const b of data) {
    const f = b ^ r.shift(); r.push(0);
    divisor.forEach((c, i) => { r[i] ^= gfMul(c, f); });
  }
  return r;
}

function encode(text) {
  const bytes = [...Buffer.from(text, 'utf8')];
  let ver = 1;
  while (ver <= 5 && 4 + 8 + bytes.length * 8 > DATA_BYTES[ver] * 8) ver++;
  if (ver > 5) throw new Error('Texto longo demais para o QR');
  const cap = DATA_BYTES[ver];

  // bits: modo byte (0100) + tamanho (8 bits) + dados + terminador + preenchimento
  const bits = [];
  const put = (v, n) => { for (let i = n - 1; i >= 0; i--) bits.push((v >>> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach(b => put(b, 8));
  put(0, Math.min(4, cap * 8 - bits.length));
  put(0, (8 - bits.length % 8) % 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let pad = 0xec; data.length < cap; pad ^= 0xec ^ 0x11) data.push(pad);
  const all = data.concat(rsRemainder(data, rsDivisor(EC_BYTES[ver])));

  // matriz
  const size = 17 + ver * 4;
  const m = Array.from({ length: size }, () => new Array(size).fill(false));
  const fn = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };

  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); } // timing
  const finder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, d !== 2 && d !== 4);
    }
  };
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  if (ver >= 2) { // um padrão de alinhamento
    const c = ver * 4 + 10;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
      set(c + dx, c + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  const drawFormat = mask => {
    const d = (1 << 3) | mask; // nível L = 01
    let r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((d << 10) | r) ^ 0x5412, bit = i => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
    set(8, size - 8, true);
  };
  drawFormat(0); // reserva as áreas de formato

  // dados em zigue-zague
  let i = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let v = 0; v < size; v++) for (let j = 0; j < 2; j++) {
      const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - v : v;
      if (!fn[y][x] && i < all.length * 8) { m[y][x] = ((all[i >>> 3] >>> (7 - (i & 7))) & 1) === 1; i++; }
    }
  }

  const MASKS = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
    (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0,
  ];
  const applyMask = k => {
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
      if (!fn[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x];
  };
  const penalty = () => {
    let p = 0;
    const lines = [];
    for (let a = 0; a < size; a++) {
      lines.push(m[a].map(Number).join(''));
      lines.push(m.map(row => Number(row[a])).join(''));
    }
    for (const l of lines) {
      for (const run of l.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
      p += 40 * ((l.match(/(?=10111010000)/g) || []).length + (l.match(/(?=00001011101)/g) || []).length);
    }
    let dark = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (m[y][x]) dark++;
      if (x < size - 1 && y < size - 1 && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    }
    const total = size * size;
    p += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return p;
  };
  let best = 0, bestP = Infinity;
  for (let k = 0; k < 8; k++) {
    applyMask(k); drawFormat(k);
    const p = penalty();
    if (p < bestP) { bestP = p; best = k; }
    applyMask(k); // desfaz
  }
  applyMask(best); drawFormat(best);
  return m;
}

// Desenha o QR no terminal com meios-blocos (2 linhas da matriz por linha de texto).
// Os módulos claros saem como blocos brancos, para funcionar em terminal de fundo escuro.
function toTerminal(m, quiet = 2) {
  const size = m.length, n = size + quiet * 2;
  const dark = (x, y) => { x -= quiet; y -= quiet; return x >= 0 && y >= 0 && x < size && y < size && m[y][x]; };
  let out = '';
  for (let y = 0; y < n; y += 2) {
    let line = '  ';
    for (let x = 0; x < n; x++) {
      const top = !dark(x, y), bot = y + 1 < n ? !dark(x, y + 1) : false; // true = claro
      line += top && bot ? '█' : top ? '▀' : bot ? '▄' : ' ';
    }
    out += line + '\n';
  }
  return out;
}

module.exports = { encode, toTerminal };
