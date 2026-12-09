#!/usr/bin/env node
// MCP server for markdown.com.vn — lets Claude Code and other MCP clients
// share and read Markdown documents (stdio transport).
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  buildHashShareUrl, buildDocShareUrl, decodeMarkdown, parseShareInput, MAX_SHARE_URL_LENGTH,
} from './encoding.js';
import * as fb from './firebase.js';
import { startLogin } from './login.js';
import { clearCredentials } from './credentials.js';
import { CLI_COMMANDS, runCli, shareInstructions } from './cli.js';

// Terminal commands (install, share, login, logout); no argument = MCP server.
if (CLI_COMMANDS.includes(process.argv[2])) {
  await runCli(process.argv.slice(2));
}

const server = new McpServer({ name: 'markdown-viewer', version: '1.0.0' });

const text = (s) => ({ content: [{ type: 'text', text: s }] });
const json = (o) => text(JSON.stringify(o, null, 2));

function tool(name, description, schema, handler) {
  server.registerTool(name, { description, inputSchema: schema }, async (args) => {
    try {
      return await handler(args);
    } catch (e) {
      return { ...text(`Lỗi: ${e.message}`), isError: true };
    }
  });
}

// Content comes either inline or from a local file.
const contentSchema = {
  markdown: z.string().optional().describe('Nội dung Markdown. Bỏ trống nếu dùng file_path.'),
  file_path: z.string().optional().describe('Đường dẫn file .md trên máy để đọc nội dung.'),
};

async function resolveContent({ markdown, file_path }) {
  if (markdown !== undefined) return markdown;
  if (file_path) return readFile(resolve(file_path), 'utf8');
  throw new Error('Cần truyền markdown hoặc file_path.');
}

function summarize(d) {
  return {
    id: d.id,
    title: d.title,
    updatedAt: d.updatedAt,
    isPublicRead: !!d.isPublicRead,
    isPublicWrite: !!d.isPublicWrite,
    sharedWithEmails: d.sharedWithEmails || [],
    editorEmails: d.editorEmails || [],
    url: buildDocShareUrl(d.id),
  };
}

// ------------------------------------------------------ no login needed
tool(
  'create_share_link',
  'Tạo link chia sẻ markdown.com.vn chứa toàn bộ nội dung đã nén trong URL (#share=). ' +
  'Không cần đăng nhập, không lưu lên server. Phù hợp với tài liệu nhỏ (< ~32 KB URL).',
  { ...contentSchema, mode: z.enum(['view', 'edit']).default('view').describe('view: chỉ xem; edit: mở ở chế độ soạn thảo') },
  async (args) => {
    const url = buildHashShareUrl(await resolveContent(args), args.mode);
    if (url.length > MAX_SHARE_URL_LENGTH) {
      return {
        ...text(`URL dài ${url.length} ký tự, vượt giới hạn ${MAX_SHARE_URL_LENGTH}. Hãy dùng save_document để lưu lên đám mây.`),
        isError: true,
      };
    }
    return text(url);
  },
);

tool(
  'read_shared_markdown',
  'Đọc nội dung Markdown từ link markdown.com.vn (#share=... hoặc ?sharedoc=...) hoặc từ id tài liệu. ' +
  'Tài liệu đám mây cần công khai, hoặc đã được chia sẻ với email của bạn (sau khi login).',
  { url_or_id: z.string().describe('Link chia sẻ hoặc id tài liệu') },
  async ({ url_or_id }) => {
    const parsed = parseShareInput(url_or_id);
    if (parsed.kind === 'hash') return text(decodeMarkdown(parsed.encoded));
    const d = await fb.getDocument(parsed.docId);
    return text(`<!-- title: ${d.title || 'Untitled'} | id: ${d.id} -->\n${d.content || ''}`);
  },
);

// ---------------------------------------------------------------- login
tool(
  'login',
  'Đăng nhập markdown.com.vn: mở trình duyệt để người dùng bấm "Cho phép". Trả về ngay; ' +
  'sau khi người dùng xác nhận, gọi whoami để kiểm tra. Chỉ cần làm một lần trên mỗi máy.',
  {},
  async () => {
    const { url, opened, alreadyPending } = await startLogin({ onSuccess: () => fb.resetSession() });
    const how = opened && !alreadyPending ? 'Đã mở trình duyệt.' : 'Hãy mở link sau trong trình duyệt:';
    return text(`${how}\n${url}\n\nĐăng nhập Google (nếu cần) và bấm "Cho phép". Link hết hạn sau 5 phút.`);
  },
);

tool('logout', 'Xoá thông tin đăng nhập markdown.com.vn đã lưu trên máy này.', {}, async () => {
  clearCredentials();
  fb.resetSession();
  return text('Đã đăng xuất.');
});

// ------------------------------------------------------- needs login
tool('whoami', 'Cho biết tài khoản markdown.com.vn mà MCP server đang dùng.', {}, async () => json(await fb.whoami()));

tool(
  'save_document',
  'Lưu Markdown lên đám mây markdown.com.vn (tạo mới, hoặc cập nhật khi truyền doc_id) và trả về link ?sharedoc=. ' +
  'Có thể đặt quyền công khai và mời email ngay trong một lần gọi. Nếu người dùng chưa nói share cho ai, ' +
  'hỏi trước: tất cả (ai có link xem / sửa) hay chỉ danh sách email (kèm quyền xem/sửa).',
  {
    ...contentSchema,
    title: z.string().optional().describe('Tiêu đề tài liệu'),
    doc_id: z.string().optional().describe('Id tài liệu đã có để cập nhật'),
    public_access: z.enum(['private', 'view', 'edit']).optional()
      .describe('private: chỉ người được mời; view: ai có link đều xem; edit: ai có link đều sửa'),
    share_with_emails: z.array(z.string()).optional().describe('Danh sách email được mời'),
    email_role: z.enum(['viewer', 'editor']).default('viewer'),
  },
  async (args) => {
    const content = await resolveContent(args);
    const { id, created } = await fb.saveDocument({ content, title: args.title, docId: args.doc_id });
    if (args.public_access) await fb.setPublicAccess(id, args.public_access);
    if (args.share_with_emails?.length) await fb.shareWithEmails(id, args.share_with_emails, args.email_role);
    const d = await fb.getDocument(id);
    return json({ created, ...summarize(d) });
  },
);

tool('list_my_documents', 'Liệt kê tài liệu đám mây của bạn (mới nhất trước).',
  { limit: z.number().int().min(1).max(200).default(50) },
  async ({ limit }) => json((await fb.listMyDocuments()).slice(0, limit).map(summarize)));

tool('list_shared_with_me', 'Liệt kê tài liệu người khác đã chia sẻ với email của bạn.',
  { limit: z.number().int().min(1).max(200).default(50) },
  async ({ limit }) => json((await fb.listSharedWithMe()).slice(0, limit).map(summarize)));

tool('set_public_access', 'Đổi quyền truy cập bằng link của tài liệu (chỉ chủ sở hữu).',
  { doc_id: z.string(), access: z.enum(['private', 'view', 'edit']) },
  async ({ doc_id, access }) => json({ id: doc_id, ...(await fb.setPublicAccess(doc_id, access)), url: buildDocShareUrl(doc_id) }));

tool(
  'share_document_by_email',
  'Chia sẻ tài liệu cho các email cụ thể (chỉ chủ sở hữu). Người được mời đăng nhập Google bằng đúng email đó ' +
  'để mở link. Server không tự gửi mail: trả về link để bạn gửi cho họ.',
  {
    doc_id: z.string(),
    emails: z.array(z.string()).min(1),
    role: z.enum(['viewer', 'editor']).default('viewer').describe('viewer: chỉ xem; editor: được sửa nội dung'),
  },
  async ({ doc_id, emails, role }) => {
    const d = await fb.shareWithEmails(doc_id, emails, role);
    return json({ ...summarize(d), url: buildDocShareUrl(doc_id, role === 'editor' ? 'edit' : 'view') });
  },
);

tool('unshare_document_by_email', 'Thu hồi quyền của các email khỏi tài liệu (chỉ chủ sở hữu).',
  { doc_id: z.string(), emails: z.array(z.string()).min(1) },
  async ({ doc_id, emails }) => json(summarize(await fb.unshareWithEmails(doc_id, emails))));

tool('delete_document', 'Xoá vĩnh viễn tài liệu đám mây (chỉ chủ sở hữu).',
  { doc_id: z.string() },
  async ({ doc_id }) => {
    await fb.deleteDocument(doc_id);
    return text(`Đã xoá ${doc_id}`);
  });

server.registerPrompt(
  'share',
  {
    description: 'Đăng Markdown lên markdown.com.vn và trả về link (hỏi share cho tất cả hay danh sách email)',
    argsSchema: { args: z.string().optional().describe('File .md, email, "sửa" / "riêng tư"…') },
  },
  ({ args }) => ({ messages: [{ role: 'user', content: { type: 'text', text: shareInstructions(args) } }] }),
);

await server.connect(new StdioServerTransport());
