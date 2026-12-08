// Browser login: start a one-shot HTTP listener on 127.0.0.1, open
// markdown.com.vn/?mcp_login=<port>&state=<nonce>; after the user clicks
// "Cho phép", the page POSTs the Firebase refresh token + config back here.
import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { PRODUCTION_URL } from './encoding.js';
import { saveCredentials } from './credentials.js';

const LOGIN_TIMEOUT_MS = 5 * 60 * 1000;
let pending = null; // only one login at a time

function openBrowser(url) {
  if (process.env.MARKDOWN_VIEWER_NO_BROWSER) return false;
  const [cmd, args] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]]
    : ['xdg-open', [url]];
  try {
    spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
    return true;
  } catch {
    return false;
  }
}

function page(title, body) {
  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;max-width:420px;margin:80px auto;text-align:center;color:#1f2328}</style>
</head><body><h2>${title}</h2><p>${body}</p></body></html>`;
}

function sameString(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * Starts the login flow and returns as soon as the browser is opened.
 * `done` resolves with the saved email once the user approves.
 */
export async function startLogin({ onSuccess } = {}) {
  if (pending) return { url: pending.url, alreadyPending: true, done: pending.done };

  const state = randomBytes(24).toString('base64url');
  let resolveDone, rejectDone;
  const done = new Promise((res, rej) => { resolveDone = res; rejectDone = rej; });
  done.catch(() => {});

  const server = createServer((req, res) => {
    if (req.method !== 'POST' || !req.url.startsWith('/callback')) {
      res.writeHead(404).end();
      return;
    }
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 64 * 1024) req.destroy(); });
    req.on('end', () => {
      const f = new URLSearchParams(raw);
      if (!sameString(f.get('state') || '', state)) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(page('Yêu cầu không hợp lệ', 'Mã xác thực không khớp. Hãy thử đăng nhập lại từ agent.'));
        return;
      }
      const creds = {
        refreshToken: f.get('refreshToken'),
        apiKey: f.get('apiKey'),
        projectId: f.get('projectId'),
        email: (f.get('email') || '').toLowerCase(),
      };
      if (!creds.refreshToken || !creds.apiKey || !creds.projectId) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          .end(page('Thiếu dữ liệu', 'Trang web không gửi đủ thông tin đăng nhập.'));
        return;
      }
      saveCredentials(creds);
      onSuccess?.(creds);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(page('Đã kết nối ✓', `Agent đã đăng nhập bằng <b>${creds.email.replace(/[<>&"]/g, '')}</b>. Bạn có thể đóng tab này.`));
      finish();
      resolveDone(creds.email);
    });
  });

  function finish() {
    clearTimeout(timer);
    server.close();
    pending = null;
  }

  await new Promise((res, rej) => server.listen(0, '127.0.0.1', res).on('error', rej));
  const { port } = server.address();
  const url = `${PRODUCTION_URL}/?mcp_login=${port}&state=${state}`;
  const timer = setTimeout(() => {
    finish();
    rejectDone(new Error('Hết thời gian chờ đăng nhập (5 phút).'));
  }, LOGIN_TIMEOUT_MS);
  timer.unref();

  pending = { url, done };
  const opened = openBrowser(url);
  return { url, opened, done };
}
