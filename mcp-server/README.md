# markdown-viewer-mcp

Share Markdown thành tài liệu online trên [markdown.com.vn](https://markdown.com.vn), ngay từ Claude Code, Cursor, VS Code hoặc terminal. Không cần copy nội dung hay gửi file.

## Cài đặt (1 lần)

```bash
npx -y markdown-viewer-mcp install
```

Lệnh này:

1. cài MCP server cho Claude Code ở **mọi repo**;
2. tạo lệnh **`/markdown`**;
3. mở trình duyệt để bạn đăng nhập Google và bấm **Cho phép**.

Cần [Node.js](https://nodejs.org) 18 trở lên.

## Dùng trong Claude Code

```
/markdown docs/plan.md                       → hỏi share cho tất cả hay danh sách email
/markdown docs/plan.md an@cty.vn sửa          → mời email, quyền sửa
/markdown README.md tất cả                    → ai có link đều xem
/markdown                                     → share Markdown Claude vừa viết
```

Bạn cũng có thể nói bằng câu thường: *"đọc link https://markdown.com.vn?sharedoc=… và tóm tắt"*, *"liệt kê tài liệu người khác share cho tôi"*, *"thu hồi quyền của an@cty.vn"*.

## Dùng từ terminal

```bash
npx -y markdown-viewer-mcp share docs/plan.md
```

Lệnh hỏi share cho ai, in link và copy sẵn vào clipboard. Muốn bỏ qua câu hỏi, ghi luôn tuỳ chọn:

| Tuỳ chọn | Ý nghĩa |
|---|---|
| `--email a@x.vn,b@y.vn` | Chỉ các email này (tài liệu riêng tư) |
| `--editor` | Người được mời được sửa (mặc định: xem) |
| `--edit` | Ai có link đều sửa được |
| `--private` | Chỉ bạn và người được mời |
| `--title "..."` | Tiêu đề (mặc định: heading `#` đầu tiên) |
| `--quick` | Link nhanh `#share=`, không lưu lên đám mây, không cần đăng nhập |

Các lệnh khác: `login`, `logout`, `help`.

## Agent khác (Claude Desktop, Cursor, VS Code…)

```json
{
  "mcpServers": {
    "markdown-viewer": {
      "command": "npx",
      "args": ["-y", "markdown-viewer-mcp"]
    }
  }
}
```

VS Code dùng khoá `"servers"` thay cho `"mcpServers"`, và thêm `"type": "stdio"`. Sau khi thêm, nói với agent *"đăng nhập markdown"*. Server có prompt **`share`**, tác dụng giống `/markdown`.

## Tools

| Tool | Cần đăng nhập | Mô tả |
|---|:---:|---|
| `create_share_link` | | Link `#share=`: nội dung nén trong URL, không lưu server |
| `read_shared_markdown` | * | Đọc nội dung từ link `#share=`, `?sharedoc=` hoặc id |
| `login` / `logout` | | Đăng nhập qua trình duyệt / xoá đăng nhập trên máy |
| `whoami` | ✓ | Tài khoản đang dùng |
| `save_document` | ✓ | Tạo hoặc cập nhật tài liệu, đặt quyền, mời email |
| `list_my_documents` | ✓ | Tài liệu của tôi |
| `list_shared_with_me` | ✓ | Tài liệu được chia sẻ với email của tôi |
| `set_public_access` | ✓ | Quyền theo link: `private` / `view` / `edit` |
| `share_document_by_email` | ✓ | Mời email với quyền `viewer` / `editor` |
| `unshare_document_by_email` | ✓ | Thu hồi quyền của email |
| `delete_document` | ✓ | Xoá tài liệu |

\* Tài liệu công khai đọc được không cần đăng nhập.

## Bảo mật

- Agent có quyền như bạn với tài liệu trên markdown.com.vn. Chỉ kết nối với agent bạn tin tưởng.
- Khi đăng nhập, trang web chỉ gửi token về `127.0.0.1` trên máy bạn, kèm mã dùng một lần hết hạn sau 5 phút. Token được lưu ở `~/.config/markdown-viewer-mcp/credentials.json` (quyền 600). Xoá bằng `logout`.
- Link `#share=` chứa toàn bộ nội dung: ai có link là đọc được.

Hướng dẫn đầy đủ: [MCP Agent Guide](https://github.com/kh0adev/Markdown-Viewer/blob/main/wiki/MCP-Agent-Guide.md).

---

## Phát triển

```bash
cd mcp-server && npm install && npm test
node src/index.js help
```

- Biến môi trường (ưu tiên hơn đăng nhập đã lưu): `MARKDOWN_VIEWER_REFRESH_TOKEN`, `FIREBASE_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_CONFIG_FILE`, `MARKDOWN_VIEWER_CONFIG_DIR`, `MARKDOWN_VIEWER_BASE_URL`; `MARKDOWN_VIEWER_NO_BROWSER=1` để không tự mở trình duyệt.
- Share theo email dùng hai trường `sharedWithEmails` / `editorEmails` trên `shared-docs`, được thực thi bởi [`firestore.rules`](https://github.com/kh0adev/Markdown-Viewer/blob/main/firestore.rules).
- Publish: `npm version patch && npm publish` (chạy test trước khi publish).
