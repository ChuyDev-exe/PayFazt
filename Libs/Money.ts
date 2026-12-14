const mxn = new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" });
const compact = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 0,
});

export const money = (cents: number) => mxn.format(cents / 100);
export const moneyShort = (cents: number) => compact.format(cents / 100);
