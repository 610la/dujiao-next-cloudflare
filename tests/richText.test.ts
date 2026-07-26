import test from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeHtmlLite } from '../worker/richText.ts'

test('rich text sanitizer preserves editor formatting and layout', () => {
  const html = [
    '<h2 style="text-align: center">Heading</h2>',
    '<p><span style="color: rgb(239, 68, 68)"><strong>Bold red</strong></span> ',
    '<em>italic</em> <u>underline</u> <s>strike</s></p>',
    '<a href="https://example.com" target="_blank" rel="noopener noreferrer">link</a>',
    '<img src="/uploads/example.png" width="640">',
    '<table><thead><tr><th>Key</th></tr></thead><tbody><tr><td>Value</td></tr></tbody></table>',
  ].join('')

  assert.equal(sanitizeHtmlLite(html), html)
})

test('rich text sanitizer removes executable HTML without stripping formatting', () => {
  const sanitized = sanitizeHtmlLite([
    '<script>alert(1)</script>',
    '<p onclick="alert(1)"><strong style="color: red">Safe</strong></p>',
    '<a href="javascript:alert(1)">bad link</a>',
    '<img src="/uploads/example.png" onerror=alert(1)>',
    '<span style="width: expression(alert(1))">unsafe style</span>',
  ].join(''))

  assert.doesNotMatch(sanitized, /<script|onclick|onerror|javascript:|expression\s*\(/i)
  assert.match(sanitized, /<strong style="color: red">Safe<\/strong>/)
  assert.match(sanitized, /<img src="\/uploads\/example\.png">/)
})
