# Markdown Viewer MCP server

MCP server (stdio) cho phép Claude Code, Claude Desktop, Cursor và các agent hỗ trợ MCP
chia sẻ và đọc tài liệu Markdown của **markdown.com.vn**: tạo link, lưu lên đám mây,
chia sẻ theo email, đọc tài liệu người khác gửi.

## Tools

| Tool | Cần đăng nhập | Mô tả |
|---|---|---|
| `create_share_link` | – | Tạo link `#share=` chứa nội dung nén trong URL (không lưu server) |
| `read_shared_markdown` | – * | Đọc nội dung từ link `#share=`, `?sharedoc=` hoặc id |
| `login` / `logout` | – | Đăng nhập qua trình duyệt / xoá đăng nhập trên máy |
| `whoami` | ✓ | Tài khoản đang dùng |
| `save_document` | ✓ | Tạo/cập nhật tài liệu đám mây, tuỳ chọn đặt quyền công khai và mời email |
| `list_my_documents` | ✓ | Tài liệu của tôi |
| `list_shared_with_me` | ✓ | Tài liệu người khác chia sẻ với email của tôi |
| `set_public_access` | ✓ | `private` / `view` / `edit` cho ai có link |
| `share_document_by_email` | ✓ | Mời email với quyền `viewer` hoặc `editor` |
| `unshare_document_by_email` | ✓ | Thu hồi quyền của email |
| `delete_document` | ✓ | Xoá tài liệu |

\* Tài liệu công khai đọc được không cần đăng nhập; tài liệu được mời theo email cần đăng nhập đúng email đó.

`markdown` có thể thay bằng `file_path` để agent gửi thẳng một file `.md` trên máy.

## Cài đặt (1 lần)

```bash
cd mcp-server && npm install
claude mcp add markdown-viewer --scope user -- node "$PWD/src/index.js"
```

Trong repo này không cần lệnh `claude mcp add`: `.mcp.json` đã khai báo sẵn.

Claude Desktop, Cursor và agent khác: thêm vào file cấu hình MCP
(`claude_desktop_config.json`, `.cursor/mcp.json`...):

```json
{
  "mcpServers": {
    "markdown-viewer": {
      "command": "node",
      "args": ["/đường/dẫn/Markdown-Viewer/mcp-server/src/index.js"]
    }
  }
}
```

## Đăng nhập

Nói với agent *"đăng nhập markdown"* (tool `login`), hoặc chạy `node src/index.js login`.
Trình duyệt mở markdown.com.vn, bạn bấm **Cho phép**, xong.

- Trang web gửi refresh token và cấu hình Firebase về MCP server qua `127.0.0.1`, server
  lưu vào `~/.config/markdown-viewer-mcp/credentials.json` (quyền 600). Không cần biến môi trường.
- Token cho toàn quyền với tài liệu của bạn. Đăng xuất: tool `logout` hoặc `node src/index.js logout`.
- Biến môi trường vẫn được ưu tiên nếu đặt: `MARKDOWN_VIEWER_REFRESH_TOKEN`,
  `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`. `MARKDOWN_VIEWER_NO_BROWSER=1` để không tự mở trình duyệt.

## Chia sẻ theo email

`share_document_by_email` ghi vào tài liệu hai trường:

- `sharedWithEmails`: mọi email được mời (viewer và editor)
- `editorEmails`: email được sửa nội dung/tiêu đề

Người được mời mở link `https://markdown.com.vn?sharedoc=<id>` và đăng nhập Google bằng
đúng email đó. Server **không tự gửi mail**: tool trả về link để bạn (hoặc agent) gửi đi.

Quyền được Firestore thực thi qua `../firestore.rules`. Phải deploy rules này thì người
được mời mới mở được tài liệu:

```bash
firebase deploy --only firestore:rules
```


## Test

```bash
npm test
```
