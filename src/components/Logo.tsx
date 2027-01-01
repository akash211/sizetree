import { useId } from 'react';

export default function Logo({ size = 26 }: { size?: number }) {
  const id = useId().replace(/:/g, '');
  const gradientId = `st-logo-${id}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="logo-mark"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#8b93ff" />
          <stop offset="0.55" stopColor="#6374ff" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9.5" fill={`url(#${gradientId})`} />
      <rect x="6" y="6" width="11" height="20" rx="2.8" fill="white" fillOpacity="0.96" />
      <rect x="19" y="6" width="7" height="9" rx="2.2" fill="white" fillOpacity="0.78" />
      <rect x="19" y="17" width="7" height="9" rx="2.2" fill="white" fillOpacity="0.54" />
    </svg>
  );
}
