export function normalizeSubject(subject: string | null | undefined): string {
  if (!subject) return '';
  let normalized = subject.trim();
  const pattern = /^(re|fw|fwd):/i;
  while (pattern.test(normalized)) {
    normalized = normalized.replace(pattern, '').trim();
  }
  return normalized.toLowerCase();
}
