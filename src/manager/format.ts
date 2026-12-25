export const formatRs = (value: number | null | undefined): string => {
  const n = Number(value);
  const safe = Number.isFinite(n) ? Math.round(n) : 0;
  return `Rs ${safe.toLocaleString('en-PK')}`;
};

export const shortOrderId = (id?: string): string =>
  `#${String(id || '').slice(0, 6).toUpperCase()}`;

export const formatOrderDate = (value: any): string => {
  if (!value) return '';
  const d =
    typeof value?.toDate === 'function'
      ? value.toDate()
      : value?.seconds
        ? new Date(value.seconds * 1000)
        : new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};
