# Dùng Markdown với Claude Code và các AI agent (MCP)

Markdown có một **MCP server**. Khi kết nối, AI agent như Claude Code, Claude Desktop, Cursor hay VS Code Copilot có thể làm việc với tài liệu của bạn trên [markdown.com.vn](https://markdown.com.vn) chỉ bằng câu lệnh thường:

- *"Tạo link share cho file `notes.md`"*
- *"Lưu báo cáo này lên markdown và chia sẻ cho an@congty.vn quyền sửa"*
- *"Đọc giúp mình nội dung link https://markdown.com.vn?sharedoc=…"*
- *"Liệt kê các tài liệu người khác đã chia sẻ với mình"*

Nhờ vậy, agent và người dùng, hoặc các agent với nhau, trao đổi tài liệu Markdown qua một đường link mở được ngay trên trình duyệt.

## Bắt đầu nhanh (Claude Code)

```bash
npx -y markdown-viewer-mcp install
```

Chỉ cần [Node.js](https://nodejs.org) 18 trở lên, không cần clone repo. Lệnh `install` làm 3 việc, chỉ cần chạy một lần:

1. Cài MCP server cho Claude Code ở **mọi repo**.
2. Tạo lệnh **`/markdown`**.
3. Mở trình duyệt để bạn bấm **Cho phép** đăng nhập.

Từ đó, ở repo bất kỳ, gõ trong Claude Code:

```
/markdown docs/plan.md
```

Claude hỏi share cho **tất cả** hay **danh sách email**, rồi trả về link online. Bỏ qua câu hỏi bằng cách ghi luôn trong lệnh:

```
/markdown docs/plan.md an@congty.vn binh@congty.vn sửa
/markdown README.md tất cả
/markdown                      ← share nội dung Markdown Claude vừa viết
```

---

## Mục lục

- [Yêu cầu](#yêu-cầu)
- [Bắt đầu nhanh (Claude Code)](#bắt-đầu-nhanh-claude-code)
- [Cài đặt](#cài-đặt)
- [Kết nối với agent](#kết-nối-với-agent)
- [Đăng nhập](#đăng-nhập)
- [Cách dùng](#cách-dùng)
- [Share từ terminal, không cần Claude](#share-từ-terminal-không-cần-claude)
- [Hai kiểu chia sẻ](#hai-kiểu-chia-sẻ)
- [Danh sách tool](#danh-sách-tool)
- [Bảo mật](#bảo-mật)
- [Xử lý sự cố](#xử-lý-sự-cố)
- [Câu hỏi thường gặp](#câu-hỏi-thường-gặp)

---

## Yêu cầu

- [Node.js](https://nodejs.org) 18 trở lên. Kiểm tra bằng `node -v`.
- [Git](https://git-scm.com).
- Một agent hỗ trợ MCP: Claude Code, Claude Desktop, Cursor, VS Code (Copilot)…
- Tài khoản Google, nếu muốn lưu và chia sẻ tài liệu trên đám mây.

---

## Cài đặt

> Hầu hết người dùng chỉ cần `npx -y markdown-viewer-mcp install` (xem [Bắt đầu nhanh](#bắt-đầu-nhanh-claude-code)), hoặc dùng `"command": "npx", "args": ["-y", "markdown-viewer-mcp"]` trong cấu hình agent. Phần dưới dành cho ai muốn chạy từ mã nguồn.

Làm một lần trên mỗi máy:

```bash
git clone https://github.com/kh0adev/Markdown-Viewer.git
cd Markdown-Viewer/mcp-server
npm install
```

Ghi nhớ đường dẫn tuyệt đối tới file `src/index.js`, các bước sau sẽ dùng. Lấy đường dẫn bằng lệnh:

```bash
echo "$PWD/src/index.js"
```

Bên dưới, đường dẫn này được viết là `/ĐƯỜNG/DẪN/mcp-server/src/index.js`.

---

## Kết nối với agent

### Claude Code

Cách nhanh nhất là chạy `npx -y markdown-viewer-mcp install` (xem [Bắt đầu nhanh](#bắt-đầu-nhanh-claude-code)). Làm thủ công:

```bash
claude mcp add markdown-viewer --scope user -- node /ĐƯỜNG/DẪN/mcp-server/src/index.js
```

`--scope user` giúp server dùng được ở mọi dự án. Cách thủ công không tạo lệnh `/markdown`. Mở Claude Code và gõ `/mcp`: `markdown-viewer` hiện trạng thái **connected** là thành công.

> Nếu bạn mở Claude Code ngay trong thư mục `Markdown-Viewer`, không cần lệnh trên: repo có sẵn file `.mcp.json`, chỉ cần đồng ý khi Claude Code hỏi.

### Claude Desktop

Mở **Settings → Developer → Edit Config**, hoặc mở trực tiếp file:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`

Thêm vào:

```json
{
  "mcpServers": {
    "markdown-viewer": {
      "command": "node",
      "args": ["/ĐƯỜNG/DẪN/mcp-server/src/index.js"]
    }
  }
}
```

Thoát hẳn rồi mở lại Claude Desktop.

### Cursor

Sửa file `~/.cursor/mcp.json` (hoặc thêm server trong phần MCP của Settings) với nội dung giống hệt Claude Desktop ở trên.

### VS Code (Copilot)

Tạo `.vscode/mcp.json` trong dự án, hoặc chạy lệnh **MCP: Add Server**:

```json
{
  "servers": {
    "markdown-viewer": {
      "type": "stdio",
      "command": "node",
      "args": ["/ĐƯỜNG/DẪN/mcp-server/src/index.js"]
    }
  }
}
```

Cursor và VS Code có thể dùng MCP prompt **`share`**, với tác dụng giống `/markdown`.

### Agent khác

Mọi agent hỗ trợ MCP qua **stdio** đều dùng được, với lệnh khởi chạy:

```
node /ĐƯỜNG/DẪN/mcp-server/src/index.js
```

---

## Đăng nhập

Hai việc sau **không cần đăng nhập**: tạo link nhanh và đọc tài liệu công khai. Mọi việc khác cần đăng nhập một lần trên mỗi máy:

1. Nói với agent: **"đăng nhập markdown"**.
2. Trình duyệt tự mở markdown.com.vn. Nếu chưa đăng nhập Google trên web, hãy đăng nhập.
3. Hộp thoại **Kết nối agent (MCP)** hiện email của bạn. Bấm **Cho phép**.
4. Tab chuyển sang trang **"Đã kết nối ✓"**. Đóng tab đó lại.
5. Hỏi agent **"whoami"** để kiểm tra: agent trả về email của bạn là xong.

Không có agent bên cạnh thì đăng nhập từ terminal:

```bash
node /ĐƯỜNG/DẪN/mcp-server/src/index.js login
```

Đăng xuất: nói **"đăng xuất markdown"**, hoặc chạy lệnh trên với `logout` thay cho `login`.

> Chỉ bấm **Cho phép** khi chính bạn vừa yêu cầu đăng nhập từ agent. Nếu tự nhiên thấy hộp thoại này, hãy bấm **Huỷ**.

---

## Cách dùng

Trong Claude Code, cách nhanh nhất là `/markdown <file>`. Ngoài ra, bạn cứ nói bằng ngôn ngữ thường, agent sẽ tự chọn tool phù hợp. Khi bạn chưa nói share cho ai, agent sẽ hỏi. Một số ví dụ:

### Gửi nhanh một tài liệu, không cần đăng nhập

> *"Tạo link share chỉ xem cho file `docs/huong-dan.md`"*

Agent trả về link dạng `https://markdown.com.vn/#share=…`, trong đó toàn bộ nội dung được nén sẵn. Ai có link đều xem được, và không có gì lưu lên server.

Muốn người nhận sửa được bản của họ thì nói *"link có quyền sửa"*.

### Lưu lên đám mây và chia sẻ

> *"Lưu file `bao-cao-q4.md` lên markdown với tiêu đề 'Báo cáo Q4', chia sẻ cho an@congty.vn quyền sửa và binh@congty.vn quyền xem"*

Agent trả về link dạng `https://markdown.com.vn?sharedoc=…`. Tài liệu hiện trong mục **Tài liệu của tôi** trên web.

### Cập nhật tài liệu đã lưu

> *"Cập nhật tài liệu 'Báo cáo Q4' bằng nội dung file mới"*

Agent tìm tài liệu trong danh sách của bạn rồi ghi đè nội dung. Link cũ vẫn dùng được.

### Đọc tài liệu người khác gửi

> *"Đọc link này và tóm tắt giúp mình: https://markdown.com.vn?sharedoc=…"*

> *"Có tài liệu nào được chia sẻ với mình không?"*

### Quản lý quyền

> *"Cho ai có link cũng xem được tài liệu 'Báo cáo Q4'"*

> *"Thu hồi quyền của binh@congty.vn"*

> *"Chuyển tài liệu này về riêng tư"*

### Xoá

> *"Xoá tài liệu 'Nháp cũ'"*

Thao tác này xoá vĩnh viễn và không khôi phục được.

---

## Share từ terminal, không cần Claude

```bash
npx -y markdown-viewer-mcp share docs/plan.md
```

Lệnh hỏi share cho ai (tất cả xem / tất cả sửa / danh sách email), in link ra màn hình và copy sẵn vào clipboard. Có thể ghi luôn lựa chọn:

| Tuỳ chọn | Ý nghĩa |
|---|---|
| `--email a@x.vn,b@y.vn` | Chỉ các email này (tài liệu để riêng tư) |
| `--editor` | Người được mời có quyền sửa (mặc định: xem) |
| `--edit` | Ai có link đều sửa được |
| `--private` | Chỉ bạn và người được mời |
| `--title "..."` | Tiêu đề (mặc định: heading `#` đầu tiên) |
| `--quick` | Link nhanh `#share=`, không lưu lên đám mây |

Gõ lệnh ngắn hơn bằng alias, ví dụ thêm vào `~/.zshrc`:

```bash
alias mdshare='npx -y markdown-viewer-mcp share'
# mdshare notes.md --email an@congty.vn
```

---

## Hai kiểu chia sẻ

| | Link nhanh `#share=` | Tài liệu đám mây `?sharedoc=` |
|---|---|---|
| Cần đăng nhập | Không | Có |
| Nội dung nằm ở đâu | Trong chính đường link | Trên đám mây markdown.com.vn |
| Kích thước | Tài liệu nhỏ (link tối đa ~32.000 ký tự) | Không giới hạn đáng kể |
| Sửa sau khi gửi | Không: sửa thì phải tạo link mới | Có: người nhận luôn thấy bản mới nhất |
| Giới hạn người xem | Không: ai có link đều xem | Có: theo link hoặc theo email |

Với tài liệu đám mây, có hai cách cấp quyền, dùng riêng hoặc kết hợp:

**Theo link**

- **Riêng tư**: chỉ bạn và những người được mời.
- **Xem**: ai có link đều xem được.
- **Sửa**: ai có link đều sửa được nội dung.

**Theo email**

- **Xem**: người được mời đọc được tài liệu.
- **Sửa**: người được mời sửa được nội dung và tiêu đề.

Người được mời mở link rồi **đăng nhập Google bằng đúng email được mời**.

Người sửa, dù qua link hay qua email, chỉ thay đổi được nội dung và tiêu đề. Chỉ chủ tài liệu mới đổi được quyền, mời người khác hay xoá tài liệu.

> MCP server **không tự gửi email**. Agent đưa bạn đường link để tự gửi qua mail, chat… Trên web, modal Share có nút **Soạn email mời** để mở app mail với nội dung soạn sẵn.

Bạn cũng mời được bằng email ngay trên web: nhấn **Share** → **Mời qua email**.

---

## Danh sách tool

Agent tự gọi các tool này, bạn không cần nhớ tên. Bảng dưới để tham khảo.

| Tool | Cần đăng nhập | Chức năng |
|---|:---:|---|
| `create_share_link` | | Tạo link nhanh `#share=` từ nội dung hoặc file |
| `read_shared_markdown` | * | Đọc nội dung từ link `#share=`, `?sharedoc=` hoặc id |
| `login` / `logout` | | Đăng nhập qua trình duyệt / đăng xuất trên máy này |
| `whoami` | ✓ | Xem tài khoản đang dùng |
| `save_document` | ✓ | Tạo hoặc cập nhật tài liệu đám mây, tuỳ chọn đặt quyền và mời email |
| `list_my_documents` | ✓ | Danh sách tài liệu của bạn |
| `list_shared_with_me` | ✓ | Danh sách tài liệu người khác chia sẻ với bạn |
| `set_public_access` | ✓ | Đặt quyền theo link: riêng tư / xem / sửa |
| `share_document_by_email` | ✓ | Mời email với quyền xem hoặc sửa |
| `unshare_document_by_email` | ✓ | Thu hồi quyền của email |
| `delete_document` | ✓ | Xoá tài liệu |

\* Tài liệu công khai đọc được mà không cần đăng nhập. Tài liệu được mời theo email thì cần đăng nhập đúng email đó.

Các tool nhận nội dung đều chấp nhận cả **đường dẫn file** trên máy, nên agent gửi được file `.md` mà không phải dán nội dung.

---

## Bảo mật

- **Agent có quyền như bạn** với tài liệu đám mây: đọc, sửa, chia sẻ, xoá. Chỉ kết nối với agent bạn tin tưởng.
- Thông tin đăng nhập được lưu tại `~/.config/markdown-viewer-mcp/credentials.json` và chỉ tài khoản máy của bạn đọc được. Đừng gửi file này cho ai.
- Khi đăng nhập, trang web chỉ gửi thông tin về **chính máy của bạn** (`127.0.0.1`), kèm mã xác thực dùng một lần, hết hạn sau 5 phút.
- Đăng xuất trên web **không** đăng xuất agent. Muốn agent ngừng truy cập, dùng `logout` trên máy đó.
- Link nhanh `#share=` chứa toàn bộ nội dung: ai có link là đọc được. Đừng dùng cho tài liệu nhạy cảm; với loại đó, hãy dùng tài liệu đám mây ở chế độ riêng tư và mời theo email.

---

## Xử lý sự cố

**`/mcp` không thấy `markdown-viewer`, hoặc báo failed**

- Chạy thử `node /ĐƯỜNG/DẪN/mcp-server/src/index.js` trong terminal. Nếu lỗi `Cannot find package`, chạy lại `npm install` trong thư mục `mcp-server`.
- Kiểm tra đường dẫn tới `index.js` phải là đường dẫn tuyệt đối.

**Claude Desktop hoặc Cursor báo không tìm thấy `node`**

App giao diện thường không đọc PATH của terminal, nhất là khi cài Node bằng nvm. Chạy `which node` (Windows: `where node`), rồi thay `"command": "node"` bằng đường dẫn đầy đủ vừa tìm được, ví dụ `"/Users/ban/.nvm/versions/node/v22.0.0/bin/node"`.

**"Chưa đăng nhập. Gọi tool `login`…"**

Nói với agent "đăng nhập markdown" và làm theo mục [Đăng nhập](#đăng-nhập).

**Trình duyệt không tự mở khi đăng nhập**

Agent luôn trả về đường link đăng nhập. Copy link đó và mở trong trình duyệt, nhớ mở trong vòng 5 phút.

**Bấm "Cho phép" xong, trình duyệt hỏi quyền hoặc báo lỗi kết nối**

- Nếu Chrome hỏi *cho phép trang truy cập thiết bị trong mạng cục bộ*, hãy chọn **Cho phép**.
- Nếu trang báo không kết nối được, có thể link đã hết hạn hoặc agent đã bị tắt. Gọi lại "đăng nhập markdown".

**"Phiên đăng nhập hết hạn hoặc bị thu hồi"**

Đăng nhập lại bằng "đăng nhập markdown".

**"Không có quyền truy cập tài liệu"**

- Tài liệu đang riêng tư và bạn không được mời.
- Hoặc bạn được mời bằng một email khác với email đang đăng nhập. Hỏi "whoami" để xem agent đang dùng email nào.

**"URL dài … vượt giới hạn"**

Tài liệu quá lớn cho link nhanh. Hãy nói agent *"lưu lên đám mây"* thay vì tạo link nhanh.

---

## Câu hỏi thường gặp

**Lệnh `/markdown` không hiện trong Claude Code?**
Chạy lại `npx -y markdown-viewer-mcp install`, rồi mở phiên Claude Code mới. Lệnh nằm ở `~/.claude/commands/markdown.md`.

**Dùng trên nhiều máy được không?**
Được. Cài đặt và đăng nhập riêng trên từng máy.

**Agent khác có đọc được tài liệu của tôi không?**
Chỉ khi tài liệu ở chế độ công khai, hoặc khi agent đó đăng nhập bằng email đã được bạn mời.

**Hai agent trao đổi tài liệu với nhau thế nào?**
Agent A lưu tài liệu và chia sẻ cho email của người dùng agent B, hoặc đặt quyền xem bằng link. Agent B đọc qua `read_shared_markdown` hoặc `list_shared_with_me`.

**Tài liệu tạo bằng agent có hiện trên web không?**
Có. Tài liệu hiện trong **Tài liệu của tôi** (bấm avatar ở góc phải), mở và sửa được như tài liệu bình thường.
