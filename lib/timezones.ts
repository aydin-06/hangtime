/** Common time zones for the trip forms. The default is Pacific, where the group lives. */
export const DEFAULT_TIMEZONE = "America/Los_Angeles";

export const COMMON_TIMEZONES: { id: string; label: string }[] = [
  { id: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { id: "America/Denver", label: "Mountain (Denver)" },
  { id: "America/Phoenix", label: "Arizona (Phoenix)" },
  { id: "America/Chicago", label: "Central (Chicago)" },
  { id: "America/New_York", label: "Eastern (New York)" },
  { id: "America/Anchorage", label: "Alaska (Anchorage)" },
  { id: "Pacific/Honolulu", label: "Hawaii (Honolulu)" },
  { id: "America/Mexico_City", label: "Mexico City" },
  { id: "America/Bogota", label: "Bogotá" },
  { id: "America/Lima", label: "Lima" },
  { id: "America/Sao_Paulo", label: "Brasília (São Paulo, Rio)" },
  { id: "America/Argentina/Buenos_Aires", label: "Buenos Aires" },
  { id: "Atlantic/Reykjavik", label: "Reykjavík" },
  { id: "Europe/London", label: "London" },
  { id: "Europe/Lisbon", label: "Lisbon" },
  { id: "Europe/Paris", label: "Paris, Madrid, Rome, Berlin" },
  { id: "Europe/Athens", label: "Athens" },
  { id: "Europe/Istanbul", label: "Istanbul" },
  { id: "Africa/Cairo", label: "Cairo" },
  { id: "Africa/Johannesburg", label: "Johannesburg" },
  { id: "Asia/Dubai", label: "Dubai" },
  { id: "Asia/Kolkata", label: "India (Delhi, Mumbai)" },
  { id: "Asia/Bangkok", label: "Bangkok" },
  { id: "Asia/Singapore", label: "Singapore" },
  { id: "Asia/Shanghai", label: "China (Shanghai, Beijing)" },
  { id: "Asia/Hong_Kong", label: "Hong Kong" },
  { id: "Asia/Seoul", label: "Seoul" },
  { id: "Asia/Tokyo", label: "Tokyo" },
  { id: "Australia/Sydney", label: "Sydney" },
  { id: "Pacific/Auckland", label: "Auckland" },
];

/** The list plus the trip's current zone if it isn't one of the common ones. */
export function zoneOptions(current?: string): { id: string; label: string }[] {
  if (current && !COMMON_TIMEZONES.some((z) => z.id === current)) {
    return [{ id: current, label: current.replace(/_/g, " ") }, ...COMMON_TIMEZONES];
  }
  return COMMON_TIMEZONES;
}
