import { MemberAvatar } from "@/components/shell/MemberAvatar";
import { faceSplit } from "@/lib/group-blocks";

type Person = { id: string; name: string; color: string; avatarUrl?: string | null };

/**
 * The faces on a free tile: avatars overlapping, each with a white ring, then a white "+N" circle for
 * the people who didn't fit. Decorative: the tile's own name already says how many are free.
 */
export function FaceStack({ ids, people, compact }: { ids: string[]; people: Map<string, Person>; compact: boolean }) {
  const size = compact ? 15 : 24;
  const overlap = compact ? 5 : 6;
  const { shown, more } = faceSplit(ids.length, compact);

  return (
    <span aria-hidden className="flex flex-nowrap items-center">
      {ids.slice(0, shown).map((id, i) => {
        const m = people.get(id);
        if (!m) return null;
        return (
          <span key={id} className="inline-flex shrink-0" style={{ marginLeft: i === 0 ? 0 : -overlap }}>
            <MemberAvatar name={m.name} color={m.color} size={size} ring src={m.avatarUrl} />
          </span>
        );
      })}
      {more > 0 && (
        <span
          className="inline-flex shrink-0 items-center justify-center rounded-full border border-line bg-white font-semibold leading-none text-ink"
          style={{ width: size, height: size, marginLeft: shown === 0 ? 0 : -overlap, fontSize: compact ? 7 : 10 }}
        >
          +{more}
        </span>
      )}
    </span>
  );
}
