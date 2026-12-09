export function LogoMark({
  size = 28,
  animated = false,
  className = "",
}: {
  size?: number;
  animated?: boolean;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={`shrink-0 ${className}`}
    >
      {/* Subtle architectural dark tile */}
      <rect width="32" height="32" rx="8" fill="#09090B" />
      <rect x="0.75" y="0.75" width="30.5" height="30.5" rx="7.25" stroke="#27272A" strokeWidth="1" />

      {/* Outer broken optical 'O' arc */}
      <path
        d="M23.5 14.2C24.2 18.8 21.1 23.2 16.5 24C11.8 24.8 7.4 21.6 6.7 17C5.9 12.3 9.1 7.9 13.7 7.1C15.5 6.8 17.3 7.1 18.8 7.8"
        stroke="#FAFAFA"
        strokeWidth="2.4"
        strokeLinecap="round"
        className={animated ? "optic-draw" : undefined}
      />

      {/* Inner optical focal ring */}
      <circle
        cx="15.2"
        cy="15.6"
        r="3.2"
        stroke="#10B981"
        strokeWidth="1.9"
        className={animated ? "optic-draw-delay" : undefined}
      />

      {/* Emerald AI citation sparkle node at the aperture */}
      <path
        d="M23.4 5.4L24.25 7.95L26.8 8.8L24.25 9.65L23.4 12.2L22.55 9.65L20 8.8L22.55 7.95L23.4 5.4Z"
        fill="#10B981"
        className={animated ? "optic-sparkle" : undefined}
      />
    </svg>
  );
}

export function BrandWordmark({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const iconSize = size === "sm" ? 24 : size === "lg" ? 36 : 28;
  const textSize = size === "sm" ? "text-[14px]" : size === "lg" ? "text-[20px]" : "text-[15px]";

  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark size={iconSize} />
      <span className={`${textSize} font-semibold tracking-tight text-ink`}>
        Optic<span className="text-accent">GEO</span>
      </span>
    </span>
  );
}
