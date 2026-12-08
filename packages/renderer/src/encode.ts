import { deflateRaw, inflateRaw } from 'pako';

const ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

function encode64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const b1 = bytes[i];
    const b2 = bytes[i + 1] ?? 0;
    const b3 = bytes[i + 2] ?? 0;
    out +=
      ALPHABET[b1 >> 2] +
      ALPHABET[((b1 & 3) << 4) | (b2 >> 4)] +
      ALPHABET[((b2 & 15) << 2) | (b3 >> 6)] +
      ALPHABET[b3 & 63];
  }
  return out;
}

function decode64(s: string): Uint8Array {
  const pad = (4 - (s.length % 4)) % 4;
  const str = s + 'A'.repeat(pad);
  const out = new Uint8Array((str.length / 4) * 3);
  let o = 0;
  for (let i = 0; i < str.length; i += 4) {
    const c = [0, 1, 2, 3].map((k) => {
      const v = ALPHABET.indexOf(str[i + k]);
      if (v < 0) throw new Error(`Ungültiges Zeichen in PlantUML-Kodierung: ${str[i + k]}`);
      return v;
    });
    out[o++] = (c[0] << 2) | (c[1] >> 4);
    out[o++] = ((c[1] & 15) << 4) | (c[2] >> 2);
    out[o++] = ((c[2] & 3) << 6) | c[3];
  }
  return out.slice(0, out.length - pad);
}

/** PlantUML-Kodierung (Deflate + PlantUML-Base64), z. B. für URL-Fragmente (FI-09) und Server-Anfragen. */
export function encodePlantUml(text: string): string {
  return encode64(deflateRaw(new TextEncoder().encode(text), { level: 9 }));
}

export function decodePlantUml(encoded: string): string {
  return new TextDecoder().decode(inflateRaw(decode64(encoded)));
}

/** Extrahiert den kodierten Quelltext aus einer PlantUML-URL (`…/plantuml/svg/XXXX`), sonst null (IM-01). */
export function extractEncodedFromUrl(input: string): string | null {
  const m = /\/(?:plantuml\/)?(?:svg|png|uml|txt|img|dsvg)\/(?:~1)?([0-9A-Za-z_-]{4,})(?:[?#].*)?$/.exec(input.trim());
  return m ? m[1] : null;
}
