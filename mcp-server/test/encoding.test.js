import { test } from 'node:test';
import assert from 'node:assert/strict';
import { encodeMarkdown, decodeMarkdown, buildHashShareUrl, parseShareInput } from '../src/encoding.js';
import { normalizeEmails } from '../src/firebase.js';

test('round-trips unicode markdown through a #share= URL', () => {
  const md = '# Xin chào 👋\n\n- **đậm** và `code`\n';
  const parsed = parseShareInput(buildHashShareUrl(md, 'edit'));
  assert.equal(parsed.kind, 'hash');
  assert.equal(decodeMarkdown(parsed.encoded), md);
  assert.doesNotMatch(encodeMarkdown(md), /[+/=]/);
});

test('parses sharedoc URLs and bare ids', () => {
  assert.deepEqual(parseShareInput('https://markdown.com.vn?sharedoc=abc-123&edit=1'), { kind: 'doc', docId: 'abc-123' });
  assert.deepEqual(parseShareInput('abc-123'), { kind: 'doc', docId: 'abc-123' });
});

test('normalizes and validates emails', () => {
  assert.deepEqual(normalizeEmails([' A@x.com', 'a@x.com', 'b@y.vn']), ['a@x.com', 'b@y.vn']);
  assert.throws(() => normalizeEmails(['nope']));
});
