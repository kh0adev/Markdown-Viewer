# Markdown Viewer MCP server

MCP server (stdio) cho phép Claude Code, Claude Desktop, Cursor và các agent hỗ trợ MCP
chia sẻ và đọc tài liệu Markdown của **markdown.com.vn**: tạo link, lưu lên đám mây,
chia sẻ theo email, đọc tài liệu người khác gửi.

## Tools

| Tool | Cần token | Mô tả |
|---|---|---|
| `create_share_link` | – | Tạo link `#share=` chứa nội dung nén trong URL (không lưu server) |
| `read_shared_markdown` | – * | Đọc nội dung từ link `#share=`, `?sharedoc=` hoặc id |
| `whoami` | ✓ | Tài khoản đang dùng |
| `save_document` | ✓ | Tạo/cập nhật tài liệu đám mây, tuỳ chọn đặt quyền công khai và mời email |
| `list_my_documents` | ✓ | Tài liệu của tôi |
| `list_shared_with_me` | ✓ | Tài liệu người khác chia sẻ với email của tôi |
| `set_public_access` | ✓ | `private` / `view` / `edit` cho ai có link |
| `share_document_by_email` | ✓ | Mời email với quyền `viewer` hoặc `editor` |
| `unshare_document_by_email` | ✓ | Thu hồi quyền của email |
| `delete_document` | ✓ | Xoá tài liệu |

\* Tài liệu công khai đọc được không cần token; tài liệu được mời theo email cần token của đúng email đó.

`markdown` có thể thay bằng `file_path` để agent gửi thẳng một file `.md` trên máy.

## Cài đặt

```bash
cd mcp-server
npm install
```

Cấu hình Firebase lấy từ `../firebase-config.js` (nếu có), hoặc biến môi trường
`FIREBASE_API_KEY` và `FIREBASE_PROJECT_ID`.

## Kết nối

**Claude Code**: repo đã có `.mcp.json` ở thư mục gốc, mở Claude Code trong repo là dùng được.
Ở dự án khác:

```bash
claude mcp add markdown-viewer --scope user \
  -e MARKDOWN_VIEWER_REFRESH_TOKEN=<token> \
  -e FIREBASE_CONFIG_FILE=/đường/dẫn/Markdown-Viewer/firebase-config.js \
  -- node /đường/dẫn/Markdown-Viewer/mcp-server/src/index.js
```

**Claude Desktop / Cursor / agent khác** (`claude_desktop_config.json`, `.cursor/mcp.json`, ...):

```json
{
  "mcpServers": {
    "markdown-viewer": {
      "command": "node",
      "args": ["/đường/dẫn/Markdown-Viewer/mcp-server/src/index.js"],
      "env": {
        "MARKDOWN_VIEWER_REFRESH_TOKEN": "<token>",
        "FIREBASE_CONFIG_FILE": "/đường/dẫn/Markdown-Viewer/firebase-config.js"
      }
    }
  }
}
```

## Lấy token

Các tool đám mây hoạt động dưới tài khoản Google của bạn trên markdown.com.vn.
Đăng nhập trên https://markdown.com.vn, mở DevTools → Console (Chrome) và chạy:

```js
const r = indexedDB.open('firebaseLocalStorageDb');
r.onsuccess = () => {
  const q = r.result.transaction('firebaseLocalStorage').objectStore('firebaseLocalStorage').getAll();
  q.onsuccess = () => {
    copy(q.result.find(x => x.value?.stsTokenManager).value.stsTokenManager.refreshToken);
    console.log('Đã copy refresh token');
  };
};
```

Đặt giá trị vào `MARKDOWN_VIEWER_REFRESH_TOKEN` (ví dụ trong `~/.zshrc`). Token này
cho toàn quyền với tài liệu của bạn: không commit, không chia sẻ. Đăng xuất trên web
sẽ không thu hồi nó; muốn thu hồi, revoke phiên trong Firebase console.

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
