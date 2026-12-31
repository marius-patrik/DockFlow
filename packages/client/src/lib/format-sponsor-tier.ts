export function formatSponsorTier(monthlyPriceInDollars: number | null | undefined): string {
  if (!monthlyPriceInDollars) return 'Custom amount';
  return `$${monthlyPriceInDollars}/month`;
}
