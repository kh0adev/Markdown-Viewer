// ========================================
// MCP login (?mcp_login=<port>&state=<nonce>)
// ========================================
// Opened by the MCP server's `login` tool (mcp-server/src/login.js). After the
// user confirms, sends the Firebase refresh token and config to the MCP server
// listening on 127.0.0.1:<port> via a top-level form POST (never to any other host).
(function () {
  var params = new URLSearchParams(window.location.search);
  var port = params.get('mcp_login');
  var state = params.get('state');
  if (!port) return;

  function stripParams() {
    params.delete('mcp_login');
    params.delete('state');
    var qs = params.toString();
    history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : '') + window.location.hash);
  }

  var portNum = Number(port);
  if (!/^\d+$/.test(port) || portNum < 1024 || portNum > 65535 || !/^[A-Za-z0-9_-]{16,128}$/.test(state || '')) {
    stripParams();
    return;
  }

  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function openModal(overlay, onClose) {
    document.body.appendChild(overlay);
    var api = window.__scriptAPI;
    if (api && api.openAppModal) {
      api.openAppModal(overlay, { onClose: onClose });
    } else {
      overlay.style.display = 'flex';
    }
  }

  function closeModal(overlay) {
    var api = window.__scriptAPI;
    if (api && api.closeAppModal) api.closeAppModal(overlay);
    overlay.remove();
  }

  function sendToAgent(user) {
    var cfg = window.__FIREBASE_CONFIG__ || {};
    var form = document.createElement('form');
    form.method = 'POST';
    form.action = 'http://127.0.0.1:' + portNum + '/callback';
    var fields = {
      state: state,
      refreshToken: user.refreshToken,
      apiKey: cfg.apiKey,
      projectId: cfg.projectId,
      email: user.email || '',
    };
    Object.keys(fields).forEach(function (k) {
      var input = document.createElement('input');
      input.type = 'hidden';
      input.name = k;
      input.value = fields[k] || '';
      form.appendChild(input);
    });
    document.body.appendChild(form);
    stripParams();
    form.submit();
  }

  function confirmConnect(user) {
    var overlay = document.createElement('div');
    overlay.className = 'reset-modal-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'mcp-connect-title');
    overlay.style.display = 'none';
    overlay.innerHTML =
      '<div class="reset-modal-box">' +
        '<p class="reset-modal-message" id="mcp-connect-title"><i class="bi bi-plug"></i> Kết nối agent (MCP)</p>' +
        '<p class="modal-subtext">Một agent trên máy này (Claude Code, Cursor…) yêu cầu truy cập tài liệu của <b>' +
          esc(user.email) + '</b>: đọc, lưu, chia sẻ và xoá.</p>' +
        '<p class="modal-subtext">Chỉ cho phép nếu bạn vừa yêu cầu đăng nhập từ agent.</p>' +
        '<div class="reset-modal-actions">' +
          '<button class="reset-modal-btn reset-modal-cancel" id="mcp-connect-cancel">Huỷ</button>' +
          '<button class="reset-modal-btn reset-modal-confirm" id="mcp-connect-allow">Cho phép</button>' +
        '</div>' +
      '</div>';

    function cancel() {
      stripParams();
      closeModal(overlay);
    }
    openModal(overlay, cancel);
    overlay.querySelector('#mcp-connect-cancel').addEventListener('click', cancel);
    overlay.querySelector('#mcp-connect-allow').addEventListener('click', function () {
      closeModal(overlay);
      sendToAgent(user);
    });
  }

  var handled = false;
  function onUser(user) {
    if (handled) return;
    if (!user) {
      if (typeof window.showAuthRequiredModal === 'function') window.showAuthRequiredModal();
      return; // wait for firebase-auth-changed after sign-in
    }
    handled = true;
    confirmConnect(user);
  }

  // auth.js is a module, so it runs after this script: the first event carries
  // the initial auth state, a later one follows a sign-in from the modal.
  window.addEventListener('firebase-auth-changed', function (e) {
    onUser(e.detail.user);
  });
})();
