export function DislikedLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="db-logo-svg"
    >
      {/* Minimal crisp white thumbs-down silhouette + sharp crimson cuff */}
      <path
        d="M17.6 4.5H8.8C7.42 4.5 6.21 5.42 5.83 6.75L3.64 14.42C3.12 16.24 4.49 18.05 6.38 18.05H11.8L10.97 22.05C10.67 23.51 11.78 24.88 13.27 24.88C14.01 24.88 14.71 24.53 15.16 23.94L18.75 19.15V5.65C18.75 5.01 18.24 4.5 17.6 4.5Z"
        fill="#FFFFFF"
      />
      <rect x="20.4" y="4.5" width="4.1" height="12.6" rx="1.6" fill="#F4212E" />
    </svg>
  );
}
