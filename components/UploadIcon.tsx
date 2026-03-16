"use client";

/**
 * Upload / add file icon — vector SVG per ui-ux-pro-max:
 * stroke consistency (1.5), scalable, currentColor for theme.
 * Standard upload metaphor: arrow up from tray.
 */
export default function UploadIcon({
  className,
  size = 24,
  strokeWidth = 1.5,
  "aria-hidden": ariaHidden = true,
}: {
  className?: string;
  size?: number;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden={ariaHidden}
    >
      {/* Tray / base */}
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      {/* Arrow shaft */}
      <path d="M12 3v12" />
      {/* Arrow head */}
      <path d="m7 8 5-5 5 5" />
    </svg>
  );
}
