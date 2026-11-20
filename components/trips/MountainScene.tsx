/** The drawn mountain scene, for a trip with no cover photo. Decoration only. */
export function MountainScene({ id = "trip-sky" }: { id?: string }) {
  return (
    <svg viewBox="0 0 350 156" preserveAspectRatio="xMidYMid slice" aria-hidden="true" className="block size-full">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFD27A" />
          <stop offset="1" stopColor="#FF9A6B" />
        </linearGradient>
      </defs>
      <rect width="350" height="156" fill={`url(#${id})`} />
      <circle cx="105" cy="56" r="22" fill="#FFF1B8" />
      <path d="M0 125 L105 59 L175 97 L252 47 L350 112 V156 H0z" fill="#2E8B57" />
      <path d="M252 47 L224 66 L245 62 L266 69 L280 66z" fill="#F6DDA6" />
      {[18, 77, 136, 196, 256, 315].map((x) => (
        <path key={x} d={`M${x} 156 L${x + 12} 112 L${x + 24} 156z`} fill="#0E3B4A" />
      ))}
    </svg>
  );
}

