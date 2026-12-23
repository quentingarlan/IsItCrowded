const format = (options) => new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
const dayFormat = format({ day: "numeric", month: "short" });
const monthYear = format({ month: "long", year: "numeric" });

export const formatDay = (date) => dayFormat.format(new Date(date));
export const formatMonthYear = (date) => monthYear.format(new Date(date));
/** 0 = janvier ; `style` : "long" ou "narrow". */
export const monthName = (month, style = "long") => format({ month: style }).format(Date.UTC(2026, month, 15));
/** 0 = lundi (le 1er juin 2026 en est un). */
export const weekdayName = (day, style = "long") => format({ weekday: style }).format(Date.UTC(2026, 5, 1 + day));
