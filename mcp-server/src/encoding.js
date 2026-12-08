// Same format as encodeMarkdownForShare / decodeMarkdownFromShare in script.js:
// pako.deflate (zlib wrapper) -> base64url without padding.
import { deflateSync, inflateSync } from 'node:zlib';

export const PRODUCTION_URL = process.env.MARKDOWN_VIEWER_BASE_URL || 'https://markdown.com.vn';
export const MAX_SHARE_URL_LENGTH = 32000; // same limit the web app uses

export function encodeMarkdown(text) {
  return deflateSync(Buffer.from(text, 'utf8'))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeMarkdown(encoded) {
  const b64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  return inflateSync(Buffer.from(b64, 'base64')).toString('utf8');
}

export function buildHashShareUrl(markdown, mode = 'view') {
  const url = `${PRODUCTION_URL}/#share=${encodeMarkdown(markdown)}`;
  return mode === 'edit' ? `${url}&edit=1` : url;
}

export function buildDocShareUrl(docId, mode = 'view') {
  const url = `${PRODUCTION_URL}?sharedoc=${encodeURIComponent(docId)}`;
  return mode === 'edit' ? `${url}&edit=1` : url;
}

// Accepts a #share= URL, a ?sharedoc= URL, or a bare document id.
export function parseShareInput(input) {
  const s = input.trim();
  const hashIdx = s.indexOf('#share=');
  if (hashIdx !== -1) {
    const rest = s.slice(hashIdx + '#share='.length);
    const amp = rest.indexOf('&');
    return { kind: 'hash', encoded: amp === -1 ? rest : rest.slice(0, amp) };
  }
  if (/^https?:\/\//i.test(s)) {
    const id = new URL(s).searchParams.get('sharedoc');
    if (!id) throw new Error('URL không chứa #share= hoặc ?sharedoc=');
    return { kind: 'doc', docId: id };
  }
  return { kind: 'doc', docId: s };
}
