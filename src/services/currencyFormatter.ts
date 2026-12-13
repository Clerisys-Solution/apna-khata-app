/**
 * Formats numbers into standard Indian accounting notation:
 * e.g., 1000000 -> "₹10,00,000"
 */
export const formatIndianFull = (amount: number): string => {
  if (isNaN(amount) || amount === 0) return '₹0';
  const isNegative = amount < 0;
  const absVal = Math.abs(amount);
  
  const formatted = absVal.toLocaleString('en-IN', {
    maximumFractionDigits: 0,
    useGrouping: true,
  });

  return `${isNegative ? '-' : ''}₹${formatted}`;
};

/**
 * Smart Indian Compact Formatter for badges, charts, and tight spaces:
 * Under 1 Lakh: 10,000 -> ₹10k, 10,500 -> ₹10.5k
 * 1 Lakh to 99 Lakh: 10,00,000 -> ₹10L, 10,50,000 -> ₹10.5L
 * 1 Crore+: 1,25,00,000 -> ₹1.25Cr, 1,50,00,000 -> ₹1.5Cr
 */
export const formatIndianCompact = (amount: number): string => {
  if (isNaN(amount) || amount === 0) return '₹0';
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';

  if (abs >= 10000000) {
    // 1 Crore+
    const cr = Number((abs / 10000000).toFixed(2));
    return `${sign}₹${cr}Cr`;
  }
  if (abs >= 100000) {
    // 1 Lakh+
    const l = Number((abs / 100000).toFixed(2));
    return `${sign}₹${l}L`;
  }
  if (abs >= 1000) {
    // 1 Thousand+
    const k = Number((abs / 1000).toFixed(2));
    return `${sign}₹${k}k`;
  }

  return `${sign}₹${abs}`;
};
