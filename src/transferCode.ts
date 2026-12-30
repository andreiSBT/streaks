// Transfer codes: 6 characters of server id + 10 characters of secret, from
// the Crockford base32 alphabet, shown as XXXX-XXXX-XXXX-XXXX. The secret
// never leaves the two devices; it's hashed into the encryption key. Pure.

export const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const ID_LENGTH = 6;
export const SECRET_LENGTH = 10;

/** Random bytes → secret characters (256 is a multiple of 32, so every character is equally likely). */
export function secretFrom(bytes: Uint8Array): string {
  return Array.from(bytes.slice(0, SECRET_LENGTH), (b) => ALPHABET[b % 32]).join('');
}

export function formatCode(id: string, secret: string): string {
  return (id + secret).match(/.{1,4}/g)!.join('-');
}

/**
 * Reads a typed or scanned code: any case, with or without dashes or spaces,
 * or a link containing it. Easily confused letters are read the Crockford way
 * (O → 0, I and L → 1). Returns null if it isn't a whole code.
 */
export function parseCode(input: string): { id: string; secret: string } | null {
  let text = input.trim();
  const fromLink = /[?&#]code=([^&#\s]+)/i.exec(text);
  if (fromLink) text = decodeURIComponent(fromLink[1]);
  const clean = text
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  if (clean.length !== ID_LENGTH + SECRET_LENGTH || ![...clean].every((c) => ALPHABET.includes(c))) return null;
  return { id: clean.slice(0, ID_LENGTH), secret: clean.slice(ID_LENGTH) };
}

/** The link a QR code carries: opening it on a phone's camera goes to the website's receive screen. */
export function transferLink(base: string, id: string, secret: string): string {
  return `${base}/transfer?code=${id}${secret}`;
}
