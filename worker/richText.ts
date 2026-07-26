export function sanitizeHtmlLite(value: string): string {
  return value
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/\s(srcdoc|formaction)\s*=\s*"[^"]*"/gi, "")
    .replace(/\s(srcdoc|formaction)\s*=\s*'[^']*'/gi, "")
    .replace(/\s(href|src|xlink:href)\s*=\s*"[\s\u0000]*(javascript|vbscript):[^"]*"/gi, " $1=\"#\"")
    .replace(/\s(href|src|xlink:href)\s*=\s*'[\s\u0000]*(javascript|vbscript):[^']*'/gi, " $1=\"#\"")
    .replace(/\sstyle\s*=\s*"[^"]*(expression\s*\(|url\s*\(\s*['\"]?\s*(javascript|vbscript):)[^"]*"/gi, "")
    .replace(/\sstyle\s*=\s*'[^']*(expression\s*\(|url\s*\(\s*['\"]?\s*(javascript|vbscript):)[^']*'/gi, "")
    .replace(/\son[a-z]+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son[a-z]+\s*=\s*'[^']*'/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/javascript:/gi, "");
}
