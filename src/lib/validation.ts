export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(value.trim());
}

export function passwordProblem(value: string): string | null {
  if (value.length < 6) return '密码至少 6 位';
  if (value.length > 200) return '密码太长了';
  return null;
}

export function uid(prefix = 'id'): string {
  const rnd = crypto.getRandomValues(new Uint8Array(6));
  return `${prefix}_${Date.now().toString(36)}${Array.from(rnd)
    .map((b) => b.toString(36).padStart(2, '0'))
    .join('')}`;
}
