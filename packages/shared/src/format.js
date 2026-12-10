export const money = (n) =>
  `R ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// South African tax year runs 1 March to the end of February; the year is the starting year.
export function currentTaxYear(now = new Date()) {
  return now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
}

export const taxYearLabel = (y) => `1 Mar ${y} – 28 Feb ${y + 1}`;
