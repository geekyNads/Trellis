// Secret patterns shared by context exclusion (before a file enters a bundle) and redaction (logs, evidence, handoffs).
// Holds patterns only; never stores secret values.

const PATTERNS: RegExp[] = [
  /AKIA[0-9A-Z]{16}/, // AWS access key id
  /gh[pousr]_[A-Za-z0-9]{20,}/, // GitHub tokens
  /sk-[A-Za-z0-9_-]{20,}/, // common API key prefix
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/, // private key header
  /(password|passwd|api[_-]?key|secret|token)\s*[:=]\s*['"]?[^\s'"]{8,}/i, // generic assignments
];

export function containsSecret(text: string): boolean {
  return PATTERNS.some((p) => p.test(text));
}

export function redact(text: string): string {
  let out = text;
  for (const p of PATTERNS) {
    const flags = p.flags.includes('g') ? p.flags : p.flags + 'g';
    out = out.replace(new RegExp(p.source, flags), '[redacted]');
  }
  return out;
}
