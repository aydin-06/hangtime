import { MemberAvatar } from "@/components/shell/MemberAvatar";

type Face = { id: string; name: string; color: string; avatarUrl: string | null };

// Confetti is scattered, static pieces (nothing moves): x%, y%, w, h, rotation, colour.
const CONFETTI: [number, number, number, number, number, string][] = [
  [4, 22, 6, 10, 20, "#F2B84B"], [12, 8, 4, 8, -30, "#4B7BB5"], [90, 14, 5, 9, 40, "#C2552D"], [96, 38, 8, 5, 10, "#4B7BB5"],
  [2, 58, 5, 8, -50, "#2F5D50"], [8, 76, 7, 4, 25, "#F2B84B"], [93, 66, 6, 8, -20, "#B04468"], [86, 86, 4, 9, 60, "#F2B84B"],
  [20, 92, 5, 5, 0, "#C2552D"], [74, 4, 6, 6, 45, "#2F5D50"], [50, 2, 4, 7, -15, "#F2B84B"], [30, 98, 6, 4, 30, "#4B7BB5"],
];

/** A taped polaroid, tilted, on scattered confetti, holding up to eight faces (the new member first). Decorative. */
export function Polaroid({ faces, groupName }: { faces: Face[]; groupName: string }) {
  return (
    <div aria-hidden className="relative mx-auto mb-4 h-[300px] w-full max-w-[340px]">
      {CONFETTI.map(([x, y, w, h, r, c], i) => (
        <span key={i} className="absolute rounded-[1px]" style={{ left: `${x}%`, top: `${y}%`, width: w, height: h, background: c, transform: `rotate(${r}deg)` }} />
      ))}
      <div className="absolute left-1/2 top-3 w-[220px] -translate-x-1/2 -rotate-[3deg] rounded-[3px] bg-white p-3 pb-4 shadow-[0_10px_24px_rgba(30,42,38,.2)]">
        <span className="absolute -top-3 left-1/2 z-10 h-5 w-20 -translate-x-1/2 rotate-[2deg] bg-sun/80 shadow-sm" />
        <div className="flex h-[168px] flex-wrap content-center items-center justify-center gap-2 rounded-[2px] bg-gradient-to-b from-[#F6C79A] to-[#EAA574] p-3">
          {faces.slice(0, 8).map((f) => (
            <MemberAvatar key={f.id} name={f.name} color={f.color} size={44} src={f.avatarUrl} ring />
          ))}
        </div>
        <p className="mt-2 text-center font-[family-name:var(--font-caveat)] whitespace-nowrap text-[20px] leading-none text-ink">welcome to the {groupName}</p>
      </div>
    </div>
  );
}
