// Game dates are calendar days, independent of browser time zone and locale.
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatDate(value: string): string {
  const [year, month, day] = value.split("-");
  return `${months[Number(month) - 1]} ${Number(day)}, ${year}`;
}
