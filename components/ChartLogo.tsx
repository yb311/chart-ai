export default function ChartLogo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" className={`text-primary shrink-0 ${className}`}>
      {/* Bar chart - ascending bars with rounded tops */}
      <rect x="10" y="26" width="7" height="14" rx="2" fill="currentColor" opacity="0.5" />
      <rect x="20.5" y="14" width="7" height="26" rx="2" fill="currentColor" opacity="0.8" />
      <rect x="31" y="4" width="7" height="36" rx="2" fill="currentColor" />
    </svg>
  );
}
