// base64 без btoa/atob (их нет в рантайме).

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(256).fill(255);
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET.charCodeAt(i)] = i;
LOOKUP['-'.charCodeAt(0)] = 62;
LOOKUP['_'.charCodeAt(0)] = 63;

export function encode(bytes) {
  if (!bytes) return '';
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const out = [];
  const CHUNK = 3 * 4096;
  for (let start = 0; start < u8.length; start += CHUNK) {
    const end = Math.min(u8.length, start + CHUNK);
    let s = '';
    let i = start;
    for (; i + 2 < end; i += 3) {
      const n = (u8[i] << 16) | (u8[i + 1] << 8) | u8[i + 2];
      s += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63] + ALPHABET[(n >> 6) & 63] + ALPHABET[n & 63];
    }
    const rest = end - i;
    if (rest === 1) {
      const n = u8[i] << 16;
      s += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63] + '==';
    } else if (rest === 2) {
      const n = (u8[i] << 16) | (u8[i + 1] << 8);
      s += ALPHABET[(n >> 18) & 63] + ALPHABET[(n >> 12) & 63] + ALPHABET[(n >> 6) & 63] + '=';
    }
    out.push(s);
  }
  return out.join('');
}

export function decode(str) {
  if (!str) return new Uint8Array(0);
  const comma = str.indexOf(',');
  if (str.startsWith('data:') && comma > 0) str = str.slice(comma + 1);
  let len = str.length;
  while (len > 0 && (str[len - 1] === '=' || str[len - 1] === '\n' || str[len - 1] === '\r' || str[len - 1] === ' ')) len--;
  const out = new Uint8Array(Math.floor((len * 3) / 4));
  let o = 0, buf = 0, bits = 0;
  for (let i = 0; i < len; i++) {
    const v = LOOKUP[str.charCodeAt(i)];
    if (v === 255) continue;
    buf = ((buf << 6) | v) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[o++] = (buf >> bits) & 255;
    }
  }
  return o === out.length ? out : out.subarray(0, o);
}
