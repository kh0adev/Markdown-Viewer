// Minimal Firebase Auth + Firestore REST client for the `shared-docs` collection
// used by the web app (see auth.js). No Firebase SDK needed.
import { readFileSync, existsSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { encodeMarkdown } from './encoding.js';
import { loadCredentials } from './credentials.js';

const COLLECTION = 'shared-docs';

// Config: env vars, then the browser login (credentials.json), then
// ../firebase-config.js of the web app (gitignored). Read on every call so a
// login made while the server runs takes effect immediately.
function fileConfig() {
  const here = dirname(fileURLToPath(import.meta.url));
  const file = process.env.FIREBASE_CONFIG_FILE || join(here, '..', '..', 'firebase-config.js');
  if (!existsSync(file)) return {};
  const src = readFileSync(file, 'utf8');
  return {
    apiKey: src.match(/apiKey:\s*["']([^"']+)["']/)?.[1],
    projectId: src.match(/projectId:\s*["']([^"']+)["']/)?.[1],
  };
}

function getConfig() {
  const creds = loadCredentials() || {};
  const file = (process.env.FIREBASE_API_KEY && process.env.FIREBASE_PROJECT_ID) ? {} : fileConfig();
  return {
    apiKey: process.env.FIREBASE_API_KEY || creds.apiKey || file.apiKey,
    projectId: process.env.FIREBASE_PROJECT_ID || creds.projectId || file.projectId,
    refreshToken: process.env.MARKDOWN_VIEWER_REFRESH_TOKEN || creds.refreshToken,
  };
}

// Without any config, fall back to the public production project so the
// no-login tools (reading public docs) still work out of the box.
const PUBLIC_DEFAULT = { projectId: 'markdown-com-vn' };

export function isConfigured() {
  const c = getConfig();
  return Boolean(c.apiKey && c.projectId);
}

function requireConfig() {
  const c = getConfig();
  if (!c.apiKey || !c.projectId) {
    throw new Error('Chưa đăng nhập. Gọi tool `login` để kết nối với markdown.com.vn.');
  }
  return c;
}

// ---------------------------------------------------------------- auth
let session = null; // { idToken, uid, email, expiresAt }

function decodeJwt(token) {
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

export function hasCredentials() {
  return Boolean(getConfig().refreshToken);
}

export function resetSession() {
  session = null;
}

async function getSession() {
  const config = requireConfig();
  const refreshToken = config.refreshToken;
  if (!refreshToken) {
    throw new Error('Chưa đăng nhập. Gọi tool `login` để kết nối với markdown.com.vn.');
  }
  if (session && session.refreshToken === refreshToken && session.expiresAt - 60_000 > Date.now()) return session;

  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${config.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: refreshToken }),
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(`Phiên đăng nhập hết hạn hoặc bị thu hồi (${body.error?.message || res.status}). Gọi tool \`login\` để đăng nhập lại.`);
  }
  const claims = decodeJwt(body.id_token);
  session = {
    refreshToken,
    idToken: body.id_token,
    uid: body.user_id,
    email: (claims.email || '').toLowerCase(),
    expiresAt: Date.now() + Number(body.expires_in) * 1000,
  };
  return session;
}

export async function whoami() {
  const s = await getSession();
  return { uid: s.uid, email: s.email };
}

// ------------------------------------------------------ firestore values
function toValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toValue(x)])) } };
}

function fromValue(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromValue);
  if ('mapValue' in v) return fromFields(v.mapValue.fields || {});
  return undefined;
}

function fromFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromValue(v)]));
}

function fromDocument(d) {
  return { id: d.name.split('/').pop(), ...fromFields(d.fields || {}) };
}

// ---------------------------------------------------------- firestore io
function dbRoot() {
  const c = getConfig();
  return `projects/${c.projectId || PUBLIC_DEFAULT.projectId}/databases/(default)/documents`;
}

async function firestore(method, path, { body, auth = true } = {}) {
  const c = getConfig();
  const headers = { 'Content-Type': 'application/json' };
  if (auth && hasCredentials()) headers.Authorization = `Bearer ${(await getSession()).idToken}`;
  const key = c.apiKey ? `${path.includes('?') ? '&' : '?'}key=${c.apiKey}` : '';
  const res = await fetch(`https://firestore.googleapis.com/v1/${path}${key}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const err = new Error(friendlyError(res.status, data.error?.message));
    err.status = res.status;
    throw err;
  }
  return data;
}

function friendlyError(status, message) {
  if (status === 403) return `Không có quyền truy cập tài liệu (${message || 'PERMISSION_DENIED'}).`;
  if (status === 404) return 'Tài liệu không tồn tại hoặc đã bị xoá.';
  return `Firestore lỗi ${status}: ${message || 'unknown'}`;
}

async function commit(writes) {
  return firestore('POST', `${dbRoot()}:commit`, { body: { writes } });
}

function docName(docId) {
  return `${dbRoot()}/${COLLECTION}/${docId}`;
}

// ------------------------------------------------------------ public API
export async function getDocument(docId) {
  return fromDocument(await firestore('GET', docName(docId)));
}

async function requireOwnedDoc(docId) {
  const me = await getSession();
  const doc = await getDocument(docId);
  if (doc.ownerUid !== me.uid) throw new Error('Chỉ chủ sở hữu mới thực hiện được thao tác này.');
  return doc;
}

/**
 * Create or update a document. Mirrors __FIREBASE_SAVE_DOC__ in auth.js:
 * new docs get ownerUid + createdAt; existing docs only get content/hash/title/updatedAt.
 */
export async function saveDocument({ content, title, docId }) {
  const me = await getSession();
  let exists = false;
  if (docId) {
    try {
      await getDocument(docId);
      exists = true;
    } catch (e) {
      if (e.status !== 404) throw e;
    }
  }
  const id = docId || randomUUID();
  const fields = { content, hash: encodeMarkdown(content), title: title || 'Untitled' };
  if (!exists) fields.ownerUid = me.uid;
  const transforms = [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }];
  if (!exists) transforms.push({ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' });

  await commit([{
    update: { name: docName(id), fields: toValue(fields).mapValue.fields },
    updateMask: { fieldPaths: Object.keys(fields) },
    updateTransforms: transforms,
    currentDocument: { exists },
  }]);
  return { id, created: !exists };
}

export async function setPublicAccess(docId, access) {
  await requireOwnedDoc(docId);
  const isPublicRead = access !== 'private';
  const isPublicWrite = access === 'edit';
  await commit([{
    update: { name: docName(docId), fields: toValue({ isPublicRead, isPublicWrite }).mapValue.fields },
    updateMask: { fieldPaths: ['isPublicRead', 'isPublicWrite'] },
    currentDocument: { exists: true },
  }]);
  return { isPublicRead, isPublicWrite };
}

export async function deleteDocument(docId) {
  await requireOwnedDoc(docId);
  await firestore('DELETE', docName(docId));
}

async function runQuery(where, orderByUpdated) {
  const structuredQuery = { from: [{ collectionId: COLLECTION }], where };
  if (orderByUpdated) structuredQuery.orderBy = [{ field: { fieldPath: 'updatedAt' }, direction: 'DESCENDING' }];
  const rows = await firestore('POST', `${dbRoot()}:runQuery`, { body: { structuredQuery } });
  return rows.filter(r => r.document).map(r => fromDocument(r.document));
}

export async function listMyDocuments() {
  const me = await getSession();
  // Same query as __FIREBASE_LOAD_MY_DOC__ (uses the existing ownerUid+updatedAt index).
  return runQuery({ fieldFilter: { field: { fieldPath: 'ownerUid' }, op: 'EQUAL', value: { stringValue: me.uid } } }, true);
}

// ------------------------------------------------------ share by e-mail
// Data model (enforced by firestore.rules):
//   sharedWithEmails: string[]  — everyone invited (viewers + editors), lower-case
//   editorEmails:     string[]  — subset allowed to edit content/title

export function normalizeEmails(emails) {
  const out = [...new Set(emails.map(e => e.trim().toLowerCase()).filter(Boolean))];
  const bad = out.filter(e => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (bad.length) throw new Error(`Email không hợp lệ: ${bad.join(', ')}`);
  return out;
}

function arrayTransform(fieldPath, kind, emails) {
  return { fieldPath, [kind]: { values: emails.map(e => ({ stringValue: e })) } };
}

export async function shareWithEmails(docId, emails, role) {
  await requireOwnedDoc(docId);
  const list = normalizeEmails(emails);
  const transforms = [
    arrayTransform('sharedWithEmails', 'appendMissingElements', list),
    arrayTransform('editorEmails', role === 'editor' ? 'appendMissingElements' : 'removeAllFromArray', list),
  ];
  await commit([{ transform: { document: docName(docId), fieldTransforms: transforms }, currentDocument: { exists: true } }]);
  return getDocument(docId);
}

export async function unshareWithEmails(docId, emails) {
  await requireOwnedDoc(docId);
  const list = normalizeEmails(emails);
  await commit([{
    transform: {
      document: docName(docId),
      fieldTransforms: [
        arrayTransform('sharedWithEmails', 'removeAllFromArray', list),
        arrayTransform('editorEmails', 'removeAllFromArray', list),
      ],
    },
    currentDocument: { exists: true },
  }]);
  return getDocument(docId);
}

export async function listSharedWithMe() {
  const me = await getSession();
  if (!me.email) throw new Error('Tài khoản không có email.');
  const docs = await runQuery({
    fieldFilter: { field: { fieldPath: 'sharedWithEmails' }, op: 'ARRAY_CONTAINS', value: { stringValue: me.email } },
  }, false); // sorted locally so no extra composite index is needed
  return docs.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}
