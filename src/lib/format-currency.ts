const cdfFormatter = new Intl.NumberFormat('fr-FR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});

export function formatCDF(value: number | string): string {
  const amount = typeof value === 'string' ? Number(value) : value;
  return `${cdfFormatter.format(Number.isFinite(amount) ? amount : 0)} FC`;
}
