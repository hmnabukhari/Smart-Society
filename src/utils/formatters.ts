export function formatCurrencyPKR(amount: number): string {
  return `PKR ${Number(amount || 0).toLocaleString('en-US')}`;
}

export function formatShortDate(dateValue: string | Date): string {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return String(dateValue);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');
}
