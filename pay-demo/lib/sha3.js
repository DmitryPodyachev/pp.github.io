// SHA3-256 (Keccak, FIPS 202) without dependencies: WebCrypto in Workers has no SHA3.
// Lanes are kept as pairs of 32-bit words: s[2i] = low, s[2i+1] = high.

const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];

// Round constants from the LFSR in FIPS 202 (computed instead of hardcoded to avoid typos).
const RC = (() => {
  const out = [];
  let r = 1;
  const bit = () => { const b = r & 1; r <<= 1; if (r & 0x100) r ^= 0x171; return b; };
  for (let i = 0; i < 24; i++) {
    let lo = 0, hi = 0;
    for (let j = 0; j < 7; j++) {
      if (bit()) {
        const p = (1 << j) - 1;
        if (p < 32) lo |= 1 << p; else hi |= 1 << (p - 32);
      }
    }
    out.push(lo >>> 0, hi >>> 0);
  }
  return out;
})();

function rot(lo, hi, n) {
  if (n === 0) return [lo, hi];
  if (n === 32) return [hi, lo];
  if (n < 32) return [(lo << n) | (hi >>> (32 - n)), (hi << n) | (lo >>> (32 - n))];
  n -= 32;
  return [(hi << n) | (lo >>> (32 - n)), (lo << n) | (hi >>> (32 - n))];
}

function keccakF(s) {
  const C = new Int32Array(10), B = new Int32Array(50);
  for (let round = 0; round < 24; round++) {
    for (let x = 0; x < 5; x++) {
      C[2 * x] = s[2 * x] ^ s[2 * x + 10] ^ s[2 * x + 20] ^ s[2 * x + 30] ^ s[2 * x + 40];
      C[2 * x + 1] = s[2 * x + 1] ^ s[2 * x + 11] ^ s[2 * x + 21] ^ s[2 * x + 31] ^ s[2 * x + 41];
    }
    for (let x = 0; x < 5; x++) {
      const p = (x + 4) % 5, n = (x + 1) % 5;
      const [rl, rh] = rot(C[2 * n], C[2 * n + 1], 1);
      const dl = C[2 * p] ^ rl, dh = C[2 * p + 1] ^ rh;
      for (let y = 0; y < 5; y++) { s[2 * (x + 5 * y)] ^= dl; s[2 * (x + 5 * y) + 1] ^= dh; }
    }
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) {
      const i = x + 5 * y, j = y + 5 * ((2 * x + 3 * y) % 5);
      const [l, h] = rot(s[2 * i], s[2 * i + 1], ROT[i]);
      B[2 * j] = l; B[2 * j + 1] = h;
    }
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      const i = x + 5 * y, a = (x + 1) % 5 + 5 * y, b = (x + 2) % 5 + 5 * y;
      s[2 * i] = B[2 * i] ^ (~B[2 * a] & B[2 * b]);
      s[2 * i + 1] = B[2 * i + 1] ^ (~B[2 * a + 1] & B[2 * b + 1]);
    }
    s[0] ^= RC[2 * round]; s[1] ^= RC[2 * round + 1];
  }
}

export function sha3_256(bytes) {
  const rate = 136;
  const padLen = rate - (bytes.length % rate);
  const m = new Uint8Array(bytes.length + padLen);
  m.set(bytes);
  m[bytes.length] ^= 0x06;
  m[m.length - 1] ^= 0x80;
  const s = new Int32Array(50);
  const dv = new DataView(m.buffer);
  for (let off = 0; off < m.length; off += rate) {
    for (let i = 0; i < rate / 4; i++) s[i] ^= dv.getInt32(off + 4 * i, true);
    keccakF(s);
  }
  const out = new Uint8Array(32), odv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) odv.setInt32(4 * i, s[i], true);
  return out;
}
