export default function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <svg className="brand-svg" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path d="M16 3 28 26H4L16 3Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M16 3v23M16 14l7.5 12M16 14 8.5 26" stroke="currentColor" strokeWidth="1" opacity=".55" />
      <circle cx="16" cy="19.5" r="2.1" fill="var(--brass, #a8854f)" />
    </svg>
  );
}
