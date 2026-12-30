export function getSponsorJobOfferLimit(override: number | null | undefined, categoryLimit: number | null | undefined): number {
  return override ?? categoryLimit ?? 0;
}
