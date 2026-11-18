import type { CalendarSource } from "@/lib/onboarding";

/** Simple drawings for the five ways to add busy times. They are our own shapes, not Google's, Apple's or Microsoft's logos. */
export function SourceIcon({ source }: { source: CalendarSource }) {
  const common = { width: 40, height: 40, viewBox: "0 0 40 40", "aria-hidden": true } as const;
  switch (source) {
    case "google":
      return (
        <svg {...common}>
          <rect x="7" y="6" width="26" height="28" rx="5" fill="#fff" stroke="#CFC6B6" />
          <path d="M7 11a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v2H7z" fill="#4B7BB5" />
          <text x="20" y="28" textAnchor="middle" fontSize="12" fontWeight="700" fill="#4B7BB5" fontFamily="Figtree, sans-serif">
            31
          </text>
        </svg>
      );
    case "apple":
      return (
        <svg {...common}>
          <rect x="7" y="6" width="26" height="28" rx="5" fill="#fff" stroke="#CFC6B6" />
          <path d="M7 11a5 5 0 0 1 5-5h16a5 5 0 0 1 5 5v1H7z" fill="#fff" />
          <text x="20" y="15" textAnchor="middle" fontSize="6" fontWeight="700" fill="#C2552D" fontFamily="Figtree, sans-serif">
            TUE
          </text>
          <text x="20" y="29" textAnchor="middle" fontSize="13" fontWeight="700" fill="#1E2A26" fontFamily="Figtree, sans-serif">
            17
          </text>
        </svg>
      );
    case "outlook":
      return (
        <svg {...common}>
          <rect x="6" y="9" width="28" height="22" rx="5" fill="#3D4F8C" />
          <rect x="11" y="15" width="18" height="10" rx="3" fill="none" stroke="#fff" strokeWidth="2" />
        </svg>
      );
    case "screenshot":
      return (
        <svg {...common}>
          <rect x="12" y="5" width="16" height="30" rx="4" fill="#fff" stroke="#1E2A26" strokeWidth="1.6" />
          <rect x="15" y="11" width="10" height="4" rx="1.2" fill="#4B7BB5" />
          <rect x="15" y="17" width="10" height="4" rx="1.2" fill="#C2552D" />
          <rect x="15" y="23" width="10" height="4" rx="1.2" fill="#6C8F3C" />
        </svg>
      );
    case "paint":
      return (
        <svg {...common}>
          <rect x="5" y="9" width="30" height="22" rx="5" fill="#EAF0EA" />
          <rect x="10" y="14" width="6" height="12" rx="2" fill="#6E9A88" />
          <rect x="18" y="14" width="6" height="7" rx="2" fill="#6E9A88" />
          <rect x="26" y="19" width="5" height="7" rx="2" fill="#6E9A88" />
        </svg>
      );
  }
}

/** A colourful calendar turning into grey blocks: "friends see busy, not what you're doing". */
export function BusyArt() {
  return (
    <svg width="96" height="60" viewBox="0 0 96 60" aria-hidden className="shrink-0">
      <rect x="2" y="2" width="38" height="56" rx="8" fill="#fff" stroke="#E4DACA" />
      <rect x="8" y="10" width="26" height="9" rx="3" fill="#4B7BB5" />
      <rect x="8" y="23" width="26" height="9" rx="3" fill="#B04468" />
      <rect x="8" y="36" width="26" height="9" rx="3" fill="#6C8F3C" />
      <path d="M44 30h8m-3-3 3 3-3 3" fill="none" stroke="#67716C" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="56" y="2" width="38" height="56" rx="8" fill="#fff" stroke="#E4DACA" />
      <rect x="62" y="10" width="26" height="9" rx="3" fill="#CFC6B6" />
      <rect x="62" y="23" width="26" height="9" rx="3" fill="#CFC6B6" />
      <rect x="62" y="36" width="26" height="9" rx="3" fill="#CFC6B6" />
    </svg>
  );
}
