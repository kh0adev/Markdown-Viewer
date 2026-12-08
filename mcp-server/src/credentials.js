// Stores the login received from the browser (see login.js) in
// ~/.config/markdown-viewer-mcp/credentials.json, readable only by the user.
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DIR = process.env.MARKDOWN_VIEWER_CONFIG_DIR
  || join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'markdown-viewer-mcp');
export const CREDENTIALS_FILE = join(DIR, 'credentials.json');

export function loadCredentials() {
  if (!existsSync(CREDENTIALS_FILE)) return null;
  try {
    return JSON.parse(readFileSync(CREDENTIALS_FILE, 'utf8'));
  } catch {
    return null;
  }
}

// { refreshToken, apiKey, projectId, email }
export function saveCredentials(creds) {
  mkdirSync(DIR, { recursive: true, mode: 0o700 });
  writeFileSync(CREDENTIALS_FILE, JSON.stringify({ ...creds, savedAt: new Date().toISOString() }, null, 2), { mode: 0o600 });
}

export function clearCredentials() {
  rmSync(CREDENTIALS_FILE, { force: true });
}
