import Link from "next/link";
import { AccountButton } from "@/components/shell/AccountButton";
import { wavePath as wave } from "@/lib/poster";

/** The palm, drawn around its crown at (0, 0): a bent trunk and five fronds. No palm on the left, so nothing crosses the greeting. */
function Palm({ x, y, height }: { x: number; y: number; height: number }) {
  const stroke = { stroke: "#0E3B4A", fill: "none", strokeLinecap: "round" as const };
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d={`M-12 ${height} Q-8 ${height / 2} 0 0`} strokeWidth="4.5" {...stroke} />
      {["q-18 1 -35 10", "q16 0 32 9", "q-13 -17 -26 -8", "q14 -18 27 -9", "q1 -26 3 -17"].map((d) => (
        <path key={d} d={`M0 0 ${d}`} strokeWidth="3.9" {...stroke} />
      ))}
    </g>
  );
}

/** The flat sunset from the Tide Poster boards: sky bands, a low sun, three wave bands, one palm, a sand edge. Decoration only. */
function PosterArt() {
  return (
    <>
      {/* Phones: 390 x 330 */}
      <svg viewBox="0 0 390 330" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 size-full lg:hidden">
        <rect width="390" height="330" fill="#FFB25B" />
        <rect width="390" height="70" fill="#FF8A5B" />
        <rect y="70" width="390" height="50" fill="#FF9E5A" />
        <circle cx="250" cy="196" r="62" fill="#FFC93C" />
        <path d={wave(390, 330, 200, 18, 97.5)} fill="#0C7C8D" />
        <path d={wave(390, 330, 232, 18, 97.5)} fill="#0B6E7E" />
        <path d={wave(390, 330, 262, 16, 97.5)} fill="#0E3B4A" />
        <path d="M0 304 Q90 286 190 300 T390 296 V330 H0z" fill="#FFF4DE" />
        <Palm x={368} y={176} height={122} />
        <path d="M150 200 l14 -8 l14 8" stroke="#FFFFFF" strokeWidth="2" fill="none" opacity=".6" />
      </svg>
      {/* Desktop: a wide strip, 1000 x 260 */}
      <svg viewBox="0 0 1000 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="absolute inset-0 hidden size-full lg:block">
        <rect width="1000" height="260" fill="#FFB25B" />
        <rect width="1000" height="50" fill="#FF8A5B" />
        <rect y="50" width="1000" height="44" fill="#FF9E5A" />
        <circle cx="640" cy="150" r="54" fill="#FFC93C" />
        <path d={wave(1000, 260, 140, 14, 125)} fill="#0C7C8D" />
        <path d={wave(1000, 260, 170, 14, 125)} fill="#0B6E7E" />
        <path d={wave(1000, 260, 198, 12, 125)} fill="#0E3B4A" />
        <path d="M0 246 Q250 230 500 244 T1000 240 V260 H0z" fill="#FFF4DE" />
        <Palm x={928} y={112} height={128} />
        <path d="M420 140 l14 -8 l14 8" stroke="#FFFFFF" strokeWidth="2" fill="none" opacity=".6" />
      </svg>
    </>
  );
}

/**
 * The top of Home: the poster, with the wordmark and account button on it and the greeting on the sky above
 * the waves. 330 px tall on phones, edge to edge; on desktop a 260 px card the width of the content column.
 * The greeting's white letters rely on their navy drop shadow, so they stay at 30 px or larger.
 */
export function PosterHeader({
  appName,
  me,
  newSuggestions,
  greeting,
  firstName,
  datePill,
}: {
  appName: string;
  me: { name: string; color: string; avatarUrl?: string | null };
  newSuggestions: number;
  greeting: string;
  firstName: string;
  datePill: string;
}) {
  // On a phone the shell pads itself by the status-bar inset; the poster pulls up under it and grows by it, so the sky
  // fills behind the status bar while the wordmark and account button sit below it.
  return (
    <header className="relative -mx-5 -mt-[calc(0.5rem+env(safe-area-inset-top))] h-[calc(330px+env(safe-area-inset-top))] overflow-hidden bg-[#FFB25B] lg:mx-0 lg:mt-0 lg:h-[260px] lg:rounded-[14px] lg:border-2 lg:border-ink">
      <PosterArt />
      <div className="relative z-10 flex items-center justify-between px-5 pt-[calc(0.875rem+env(safe-area-inset-top))] lg:absolute lg:right-5 lg:top-4 lg:p-0">
        <Link href="/" className="font-display text-xl font-bold uppercase tracking-[0.14em] text-white no-underline [text-shadow:0_2px_0_rgba(14,59,74,.35)] hover:text-white lg:hidden">
          {appName}
        </Link>
        <AccountButton me={me} newSuggestions={newSuggestions} />
      </div>
      <div className="relative z-10 px-5 pt-[22px] lg:px-8 lg:pt-7">
        <p className="inline-block rounded-full bg-ink px-2.5 py-[5px] text-xs font-extrabold uppercase tracking-[0.14em] text-sun">{datePill}</p>
        <h1 className="mt-2 font-display text-[1.875rem] font-bold leading-[1.05] text-white [text-shadow:4px_4px_0_var(--ink)] min-[360px]:text-4xl">
          {greeting}, {firstName}
        </h1>
      </div>
    </header>
  );
}
