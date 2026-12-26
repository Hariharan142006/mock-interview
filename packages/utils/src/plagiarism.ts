/**
 * Normalizes source code into canonical tokens (strips comments & whitespace)
 * and computes a 64-bit SimHash hex digest for plagiarism similarity detection.
 */
export function normalizeCodeTokens(code: string): string[] {
  const stripped = code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/#.*$/gm, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return stripped
    .split(/[^A-Za-z0-9_]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

function fnv1a64(token: string): bigint {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < token.length; i++) {
    hash ^= BigInt(token.charCodeAt(i));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash;
}

export function computeCodeSimHash(code: string): string {
  const tokens = normalizeCodeTokens(code);
  if (tokens.length === 0) return '0'.repeat(16);

  const weights = new Array<number>(64).fill(0);
  // Shingle pairs for stronger structural signal
  for (let i = 0; i < tokens.length; i++) {
    const shingle = i + 1 < tokens.length ? `${tokens[i]}:${tokens[i + 1]}` : tokens[i];
    const h = fnv1a64(shingle);
    for (let bit = 0; bit < 64; bit++) {
      if ((h >> BigInt(bit)) & 1n) {
        weights[bit] += 1;
      } else {
        weights[bit] -= 1;
      }
    }
  }

  let fp = 0n;
  for (let bit = 0; bit < 64; bit++) {
    if (weights[bit] > 0) {
      fp |= 1n << BigInt(bit);
    }
  }
  return fp.toString(16).padStart(16, '0');
}

export function computeSimHashSimilarityPct(hashA: string, hashB: string): number {
  const a = BigInt(`0x${hashA}`);
  const b = BigInt(`0x${hashB}`);
  let xor = a ^ b;
  let diffBits = 0;
  while (xor > 0n) {
    diffBits += Number(xor & 1n);
    xor >>= 1n;
  }
  return Math.round(((64 - diffBits) / 64) * 100);
}
