// Terminal commands: install, share, login, logout.
//   node src/index.js install            — add the MCP server to Claude Code for every repo,
//                                          create the /markdown command, then log in
//   node src/index.js share <file> [...] — share a file without Claude
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildHashShareUrl, buildDocShareUrl, MAX_SHARE_URL_LENGTH } from './encoding.js';
import * as fb from './firebase.js';
import { startLogin } from './login.js';
import { clearCredentials, CREDENTIALS_FILE } from './credentials.js';

const SERVER_NAME = 'markdown-viewer';
const INDEX_JS = join(dirname(fileURLToPath(import.meta.url)), 'index.js');
const COMMAND_MARKER = '<!-- markdown-viewer-mcp -->';
const PACKAGE_NAME = 'markdown-viewer-mcp';

// How agents should launch the server. Under `npx` this file lives in a
// throw-away cache, so register `npx -y <package>` instead of the file path.
// Absolute node/npx paths keep GUI apps (no shell PATH) working.
function serverCommand() {
  if (/[\\/]_npx[\\/]/.test(INDEX_JS)) {
    const npx = join(dirname(process.execPath), process.platform === 'win32' ? 'npx.cmd' : 'npx');
    return { command: existsSync(npx) ? npx : 'npx', args: ['-y', PACKAGE_NAME] };
  }
  return { command: process.execPath, args: [INDEX_JS] };
}

export const CLI_COMMANDS = ['install', 'share', 'login', 'logout', 'help', '--help', '-h'];

// ------------------------------------------------------------- helpers
export function titleFrom(content, file) {
  const h = content.match(/^#\s+(.+?)\s*#*\s*$/m);
  return h ? h[1].trim() : basename(file).replace(/\.(md|markdown|mdx|txt)$/i, '');
}

function copyToClipboard(textToCopy) {
  const cmds = process.platform === 'darwin' ? [['pbcopy', []]]
    : process.platform === 'win32' ? [['clip', []]]
    : [['wl-copy', []], ['xclip', ['-selection', 'clipboard']], ['xsel', ['--clipboard', '--input']]];
  for (const [cmd, args] of cmds) {
    const r = spawnSync(cmd, args, { input: textToCopy });
    if (r.status === 0) return true;
  }
  return false;
}

function parseArgs(argv) {
  const opts = { files: [], emails: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--edit') opts.access = 'edit';
    else if (a === '--private') opts.access = 'private';
    else if (a === '--quick') opts.quick = true;
    else if (a === '--editor') opts.role = 'editor';
    else if (a === '--title') opts.title = argv[++i];
    else if (a === '--email') opts.emails.push(...(argv[++i] || '').split(','));
    else if (a.startsWith('--')) throw new Error(`Không hiểu tuỳ chọn ${a}`);
    else opts.files.push(a);
  }
  return opts;
}

async function login() {
  const { url, opened, done } = await startLogin();
  console.log(opened ? `Đã mở trình duyệt, hãy bấm "Cho phép". Nếu không thấy, mở: ${url}` : `Mở link này để đăng nhập: ${url}`);
  const email = await done;
  console.log(`✓ Đã đăng nhập: ${email}`);
}

async function loggedInEmail() {
  if (!fb.hasCredentials()) return null;
  try {
    return (await fb.whoami()).email;
  } catch {
    return null;
  }
}

// Asks who to share with when no access/email flag was given (TTY only).
// Prompts go to stderr so stdout stays just the link (pipe-friendly).
async function askAudience(opts, canUseCloud) {
  if (opts.access || opts.emails.length || !process.stdin.isTTY) return;
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    console.error('Chia sẻ cho ai?');
    console.error('  1) Tất cả: ai có link đều xem');
    console.error('  2) Tất cả: ai có link đều sửa');
    console.error(canUseCloud ? '  3) Chỉ danh sách email' : '  3) Chỉ danh sách email (cần `login` trước)');
    const choice = (await rl.question('Chọn [1]: ')).trim() || '1';
    if (choice === '2') opts.access = 'edit';
    else if (choice === '3') {
      if (!canUseCloud) throw new Error('Mời email cần đăng nhập: chạy `login` trước.');
      const raw = await rl.question('Email (cách nhau bằng dấu phẩy): ');
      opts.emails.push(...raw.split(/[\s,;]+/).filter(Boolean));
      if (!opts.emails.length) throw new Error('Chưa nhập email nào.');
      fb.normalizeEmails(opts.emails); // validate before saving anything
      const role = (await rl.question('Quyền: 1) Xem  2) Sửa  [1]: ')).trim();
      if (role === '2') opts.role = 'editor';
    } else if (choice !== '1') throw new Error(`Lựa chọn không hợp lệ: ${choice}`);
  } finally {
    rl.close();
  }
}

// --------------------------------------------------------------- share
async function share(argv) {
  const opts = parseArgs(argv);
  if (opts.files.length !== 1) throw new Error('Cách dùng: share <file.md> [--edit|--private] [--email a@x,b@y [--editor]] [--title "..."] [--quick]');
  const file = resolve(opts.files[0]);
  const content = await readFile(file, 'utf8');
  const title = opts.title || titleFrom(content, file);
  const useCloud = !opts.quick && fb.hasCredentials();
  await askAudience(opts, useCloud);

  let url;
  let note = '';
  if (useCloud) {
    const { id } = await fb.saveDocument({ content, title });
    const access = opts.access || (opts.emails.length ? 'private' : 'view');
    await fb.setPublicAccess(id, access);
    if (opts.emails.length) await fb.shareWithEmails(id, opts.emails, opts.role || 'viewer');
    url = buildDocShareUrl(id, access === 'edit' || opts.role === 'editor' ? 'edit' : 'view');
    note = access === 'private' ? `riêng tư, mời: ${fb.normalizeEmails(opts.emails).join(', ')}` : `ai có link đều ${access === 'edit' ? 'sửa' : 'xem'} được`;
  } else {
    if (opts.emails.length || opts.access === 'private') {
      throw new Error('Mời email / riêng tư cần đăng nhập: chạy `login` trước.');
    }
    url = buildHashShareUrl(content, opts.access === 'edit' ? 'edit' : 'view');
    if (url.length > MAX_SHARE_URL_LENGTH) throw new Error('File quá lớn cho link nhanh: chạy `login` để lưu lên đám mây.');
    note = 'link nhanh, nội dung nằm trong link' + (opts.quick ? '' : ' (chạy `login` để lưu lên đám mây)');
  }

  console.log(url);
  const copied = copyToClipboard(url);
  console.error(`✓ "${title}": ${note}${copied ? ' · đã copy vào clipboard' : ''}`);
}

// ------------------------------------------------------------- install
const SLASH_COMMAND = `---
description: Đăng file Markdown lên markdown.com.vn và trả về link xem online
argument-hint: "[file.md] [email...] [sửa|riêng tư]"
allowed-tools: mcp__${SERVER_NAME}__save_document, mcp__${SERVER_NAME}__create_share_link, mcp__${SERVER_NAME}__share_document_by_email, mcp__${SERVER_NAME}__list_my_documents, mcp__${SERVER_NAME}__whoami, mcp__${SERVER_NAME}__login
---
${COMMAND_MARKER}
Share Markdown lên markdown.com.vn. Tham số: $ARGUMENTS

1. Xác định nội dung:
   - Có đường dẫn file: dùng \`file_path\` (đường dẫn tuyệt đối), đừng đọc rồi dán nội dung.
   - Không có file: dùng Markdown vừa viết trong hội thoại. Nếu không có, chọn file .md liên quan nhất trong repo; còn mơ hồ thì hỏi.
2. Xác định người được xem. Nếu tham số đã có email, hoặc chữ "tất cả"/"public"/"sửa"/"edit"/"riêng tư"/"private", dùng luôn. Nếu không, HỎI người dùng trước khi lưu (dùng AskUserQuestion nếu có), một câu với các lựa chọn:
   - "Tất cả — ai có link đều xem" (mặc định)
   - "Tất cả — ai có link đều sửa"
   - "Chỉ danh sách email" → hỏi tiếp danh sách email và quyền Xem/Sửa
3. Gọi \`save_document\`:
   - \`title\`: heading \`#\` đầu tiên, nếu không có thì lấy tên file.
   - Danh sách email: \`share_with_emails\` = các email, \`public_access\` = "private"; \`email_role\` = "editor" nếu chọn quyền sửa, ngược lại "viewer".
   - Tất cả: \`public_access\` = "edit" nếu chọn sửa, còn lại "view".
   - Nếu file này đã được share trước đó trong hội thoại, truyền \`doc_id\` cũ để cập nhật thay vì tạo mới.
4. Nếu lỗi "Chưa đăng nhập": gọi \`create_share_link\` để có link ngay (chỉ khi không có email/riêng tư), rồi nhắc người dùng chạy \`/markdown\` lại sau khi gọi \`login\` để lưu lên đám mây.
5. Trả lời ngắn: link (dòng riêng), tiêu đề, ai xem/sửa được. Không in lại nội dung tài liệu.
`;

// Same instructions, served as the MCP prompt `share` for agents other than Claude Code.
export function shareInstructions(args = '') {
  return SLASH_COMMAND.split(COMMAND_MARKER)[1].replace('$ARGUMENTS', args || '(không có)').trim();
}

function claudeConfigDir() {
  return process.env.CLAUDE_CONFIG_DIR || join(homedir(), '.claude');
}

async function install() {
  // 1. MCP server for every repo (user scope).
  const { command, args } = serverCommand();
  const claude = spawnSync('claude', ['mcp', 'get', SERVER_NAME], { encoding: 'utf8' });
  if (claude.error) {
    console.log('• Không tìm thấy lệnh `claude`. Thêm server thủ công vào agent của bạn:');
    console.log(JSON.stringify({ mcpServers: { [SERVER_NAME]: { command, args } } }, null, 2));
  } else if (claude.status === 0) {
    console.log(`• Claude Code đã có server "${SERVER_NAME}", bỏ qua.`);
  } else {
    const add = spawnSync('claude', ['mcp', 'add', SERVER_NAME, '--scope', 'user', '--', command, ...args], { encoding: 'utf8' });
    if (add.status !== 0) throw new Error(`claude mcp add thất bại: ${add.stderr || add.stdout}`);
    console.log(`✓ Đã thêm MCP server "${SERVER_NAME}" cho mọi repo (Claude Code, scope user).`);
  }

  // 2. /markdown slash command.
  const cmdFile = join(claudeConfigDir(), 'commands', 'markdown.md');
  if (existsSync(cmdFile) && !readFileSync(cmdFile, 'utf8').includes(COMMAND_MARKER)) {
    console.log(`• ${cmdFile} đã tồn tại và không phải do công cụ này tạo, giữ nguyên.`);
  } else {
    await mkdir(dirname(cmdFile), { recursive: true });
    await writeFile(cmdFile, SLASH_COMMAND);
    console.log('✓ Đã tạo lệnh /markdown trong Claude Code.');
  }

  // 3. Login.
  const email = await loggedInEmail();
  if (email) console.log(`✓ Đã đăng nhập sẵn: ${email}`);
  else await login();

  console.log('\nXong. Trong Claude Code ở repo bất kỳ: /markdown docs/plan.md');
}

// ----------------------------------------------------------------- run
const HELP = `markdown-viewer-mcp — share Markdown lên markdown.com.vn

  npx -y ${PACKAGE_NAME} <lệnh>

  install                  Cài cho Claude Code (mọi repo) + lệnh /markdown + đăng nhập
  share <file.md>          Đăng file, in link và copy vào clipboard
      --edit               ai có link đều sửa được (mặc định: chỉ xem)
      --private            chỉ người được mời
      --email a@x,b@y      mời theo email (mặc định riêng tư) · --editor: quyền sửa
      --title "..."        tiêu đề (mặc định: heading đầu tiên)
      --quick              link nhanh #share=, không lưu lên đám mây
  login | logout           Đăng nhập qua trình duyệt / đăng xuất
  (không tham số)          Chạy MCP server (stdio)

Thông tin đăng nhập: ${CREDENTIALS_FILE}`;

export async function runCli(argv) {
  const [cmd, ...rest] = argv;
  try {
    if (cmd === 'install') await install();
    else if (cmd === 'share') await share(rest);
    else if (cmd === 'login') await login();
    else if (cmd === 'logout') { clearCredentials(); console.log('Đã đăng xuất.'); }
    else console.log(HELP);
    process.exit(0);
  } catch (e) {
    console.error(`Lỗi: ${e.message}`);
    process.exit(1);
  }
}
