import type { SVGProps } from 'react';

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
  filled?: boolean;
}

/** X-style left-rail Daily Top (Flame) — outline inactive, solid filled active */
export function DailyTopIcon({ size = 26, filled = false, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {filled ? (
        <path
          d="M12.63 2.18a.75.75 0 0 0-1.08.28C10.5 4.35 9.1 6.08 7.82 7.5c-1.8 2-3.32 3.92-3.32 6.75A7.5 7.5 0 0 0 12 21.75a7.5 7.5 0 0 0 7.5-7.5c0-3.33-1.7-6.13-3.63-8.33-.86-.98-1.78-1.84-2.55-2.66-.27-.29-.47-.68-.69-1.08ZM12 18.75a3.25 3.25 0 0 1-3.25-3.25c0-1.36.75-2.43 1.7-3.48.55-.6 1.12-1.2 1.55-1.88.43.68 1 1.28 1.55 1.88.95 1.05 1.7 2.12 1.7 3.48A3.25 3.25 0 0 1 12 18.75Z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M12.2 2.95C10.95 5.2 9.4 6.85 8.2 8.2 6.5 10.1 5.25 11.78 5.25 14.25a6.75 6.75 0 1 0 13.5 0c0-2.92-1.48-5.4-3.28-7.45-.88-1-2.08-2.2-3.27-3.85Zm-.2 15.8a3.25 3.25 0 0 1-3.25-3.25c0-1.35.78-2.36 1.85-3.52.52-.56 1.03-1.12 1.4-1.73.37.61.88 1.17 1.4 1.73 1.07 1.16 1.85 2.17 1.85 3.52A3.25 3.25 0 0 1 12 18.75Z"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}

/** X-style left-rail All-Time (Ranking Bars / Podium) — crisp geometric outline & solid filled */
export function AllTimeIcon({ size = 26, filled = false, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {filled ? (
        <>
          <rect x="3" y="11" width="5" height="10" rx="1.6" fill="currentColor" />
          <rect x="9.5" y="3.5" width="5" height="17.5" rx="1.6" fill="currentColor" />
          <rect x="16" y="7.5" width="5" height="13.5" rx="1.6" fill="currentColor" />
        </>
      ) : (
        <>
          <rect x="3.5" y="11.5" width="4.2" height="9" rx="1.3" stroke="currentColor" strokeWidth="1.9" />
          <rect x="9.9" y="4" width="4.2" height="16.5" rx="1.3" stroke="currentColor" strokeWidth="1.9" />
          <rect x="16.3" y="8" width="4.2" height="12.5" rx="1.3" stroke="currentColor" strokeWidth="1.9" />
        </>
      )}
    </svg>
  );
}

/** X-style left-rail Latest (Clock) — crisp outline & solid filled */
export function LatestIcon({ size = 26, filled = false, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {filled ? (
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 2.25C6.615 2.25 2.25 6.615 2.25 12S6.615 21.75 12 21.75 21.75 17.385 21.75 12 17.385 2.25 12 2.25Zm.9 4.75a.9.9 0 0 0-1.8 0v5.35c0 .27.12.53.33.7l3.35 2.75a.9.9 0 1 0 1.14-1.39l-3.02-2.48V7Z"
          fill="currentColor"
        />
      ) : (
        <>
          <circle cx="12" cy="12" r="8.8" stroke="currentColor" strokeWidth="1.9" />
          <path
            d="M12 7.2V12.2L15.4 14.8"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
    </svg>
  );
}

/** X-style Reply Speech Bubble */
export function XReplyIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Repost Double Arrows */
export function XRepostIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Heart (Like) */
export function XHeartIcon({ size = 19, filled = false, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {filled ? (
        <path
          d="M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"
          fill="currentColor"
        />
      ) : (
        <path
          d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.552 1.12-.633 2.78.479 4.82 1.074 1.97 3.257 4.27 7.129 6.61 3.87-2.34 6.052-4.64 7.126-6.61 1.111-2.04 1.03-3.7.477-4.82-.561-1.13-1.666-1.84-2.908-1.91zm4.187 7.69c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.56 4.798 2.01 1.429-1.45 3.146-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"
          fill="currentColor"
        />
      )}
    </svg>
  );
}

/** X-style 4-Bar Views / Impressions Histogram */
export function XViewsIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Custom X-proportioned Thumbs Down (Dislike) — crisp outline inactive, solid filled active */
export function XDislikeIcon({ size = 19, filled = false, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {filled ? (
        <path
          d="M18.25 3.5h2.25A1.5 1.5 0 0 1 22 5v7.5a1.5 1.5 0 0 1-1.5 1.5h-2.25a1 1 0 0 1-1-1v-8.5a1 1 0 0 1 1-1Zm-3.25.25H7.22a2.6 2.6 0 0 0-2.5 1.88l-1.92 6.72A2.4 2.4 0 0 0 5.1 15.4h4.76l-.72 3.45a2.1 2.1 0 0 0 2.06 2.53c.65 0 1.26-.3 1.65-.83l3.15-4.31V4.75a1 1 0 0 0-1-1Z"
          fill="currentColor"
        />
      ) : (
        <>
          <path
            d="M17.25 13.75V4.5H7.32a2 2 0 0 0-1.92 1.44l-1.88 6.56a1.85 1.85 0 0 0 1.78 2.35h5.2l-.73 3.55a1.55 1.55 0 0 0 2.75 1.25l3.73-5.15c.2-.28.35-.6.45-.94"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="17.25"
            y="4.25"
            width="3.75"
            height="9.75"
            rx="1.15"
            stroke="currentColor"
            strokeWidth="1.85"
          />
        </>
      )}
    </svg>
  );
}

/** Custom X-proportioned Thumbs Up (Comment Like) — crisp outline inactive, solid filled active */
export function XLikeThumbIcon({ size = 16, filled = false, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      {filled ? (
        <path
          d="M5.75 20.5H3.5A1.5 1.5 0 0 1 2 19v-7.5A1.5 1.5 0 0 1 3.5 10h2.25a1 1 0 0 1 1 1v8.5a1 1 0 0 1-1 1Zm3.25-.25h7.78a2.6 2.6 0 0 0 2.5-1.88l1.92-6.72A2.4 2.4 0 0 0 18.9 8.6h-4.76l.72-3.45a2.1 2.1 0 0 0-2.06-2.53c-.65 0-1.26.3-1.65.83L8 7.76v11.49a1 1 0 0 0 1 1Z"
          fill="currentColor"
        />
      ) : (
        <>
          <path
            d="M6.75 10.25v9.25h9.93a2 2 0 0 0 1.92-1.44l1.88-6.56a1.85 1.85 0 0 0-1.78-2.35h-5.2l.73-3.55a1.55 1.55 0 0 0-2.75-1.25L7.75 9.5c-.2.28-.35.6-.45.94"
            stroke="currentColor"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <rect
            x="3"
            y="10"
            width="3.75"
            height="9.75"
            rx="1.15"
            stroke="currentColor"
            strokeWidth="1.85"
          />
        </>
      )}
    </svg>
  );
}

/** X-style Share Tray Arrow */
export function XShareIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Verified Sunburst Badge */
export function XVerifiedIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" fill="none" aria-hidden="true" {...props}>
      <path
        d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Search Magnifier */
export function XSearchIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M10.25 3.75c-3.59 0-6.5 2.91-6.5 6.5s2.91 6.5 6.5 6.5c1.795 0 3.419-.726 4.596-1.904 1.178-1.177 1.904-2.801 1.904-4.596 0-3.59-2.91-6.5-6.5-6.5zm-8.5 6.5c0-4.694 3.806-8.5 8.5-8.5s8.5 3.806 8.5 8.5c0 1.986-.682 3.815-1.824 5.262l4.781 4.781-1.414 1.414-4.781-4.781c-1.447 1.142-3.276 1.824-5.262 1.824-4.694 0-8.5-3.806-8.5-8.5z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Back Arrow */
export function XBackArrowIcon({ size = 20, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M7.414 13l5.043 5.04-1.414 1.42L3.586 12l7.457-7.46 1.414 1.42L7.414 11H21v2H7.414z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Refresh / Sync */
export function XRefreshIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 4a8 8 0 0 0-6.85 3.88H8v1.9H2.5V4.25h1.9v2.3A9.9 9.9 0 0 1 12 2.1c5.08 0 9.28 3.83 9.84 8.76h-1.92A8 8 0 0 0 12 4Zm7.6 10.22v2.3A9.9 9.9 0 0 1 12 21.9c-5.08 0-9.28-3.83-9.84-8.76h1.92A8 8 0 0 0 18.85 16.12H16v-1.9h5.5v5.53h-1.9v-5.53Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Link Chain */
export function XLinkIcon({ size = 19, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M18.36 5.64c-1.95-1.96-5.11-1.96-7.07 0L9.88 7.05 8.46 5.64l1.42-1.42c2.73-2.73 7.16-2.73 9.9 0 2.73 2.74 2.73 7.17 0 9.9l-1.42 1.42-1.41-1.42 1.41-1.41c1.96-1.96 1.96-5.12 0-7.07zm-2.12 3.53l-7.07 7.07-1.41-1.41 7.07-7.07 1.41 1.41zm-12.02.71l1.42-1.42 1.41 1.42-1.41 1.41c-1.96 1.96-1.96 5.12 0 7.07 1.95 1.96 5.11 1.96 7.07 0l1.41-1.41 1.42 1.41-1.42 1.42c-2.73 2.73-7.16 2.73-9.9 0-2.73-2.74-2.73-7.17 0-9.9z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Close Cross */
export function XCloseIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M10.59 12L4.54 5.96l1.42-1.42L12 10.59l6.04-6.05 1.42 1.42L13.41 12l6.05 6.04-1.42 1.42L12 13.41l-6.04 6.05-1.42-1.42L10.59 12z"
        fill="currentColor"
      />
    </svg>
  );
}

/** X-style Plus (Mobile Compose) */
export function XPlusIcon({ size = 22, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path d="M11 11V4h2v7h7v2h-7v7h-2v-7H4v-2h7z" fill="currentColor" />
    </svg>
  );
}

/** X-style Calendar */
export function XCalendarIcon({ size = 15, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M7 4V3h2v1h6V3h2v1h1.5C19.89 4 21 5.12 21 6.5v12c0 1.38-1.11 2.5-2.5 2.5h-13C4.12 21 3 19.88 3 18.5v-12C3 5.12 4.12 4 5.5 4H7zm0 2H5.5c-.27 0-.5.22-.5.5v12c0 .28.23.5.5.5h13c.28 0 .5-.22.5-.5v-12c0-.28-.22-.5-.5-.5H17v1h-2V6H9v1H7V6zm0 6h2v-2H7v2zm0 4h2v-2H7v2zm4-4h2v-2h-2v2zm0 4h2v-2h-2v2zm4-4h2v-2h-2v2z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Crisp External Arrow (top-right) */
export function XExternalIcon({ size = 13, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M14 4h6v6h-2V7.41l-8.29 8.3-1.42-1.42L16.59 6H14V4ZM5 5h6v2H7v10h10v-4h2v6H5V5Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Crisp Checkmark */
export function XCheckIcon({ size = 17, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9.64 18.952l-5.55-4.861 1.317-1.504 3.951 3.459 8.459-10.948L19.4 6.32 9.64 18.952z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Crisp Chevron Left / Right for Lightbox */
export function XChevronLeftIcon({ size = 22, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M14.707 5.293a1 1 0 0 1 0 1.414L9.414 12l5.293 5.293a1 1 0 0 1-1.414 1.414l-6-6a1 1 0 0 1 0-1.414l6-6a1 1 0 0 1 1.414 0Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function XChevronRightIcon({ size = 22, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9.293 5.293a1 1 0 0 1 1.414 0l6 6a1 1 0 0 1 0 1.414l-6 6a1 1 0 0 1-1.414-1.414L14.586 12 9.293 6.707a1 1 0 0 1 0-1.414Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Clean X-style Spinning Ring Loader */
export function XSpinnerIcon({ size = 20, className = '', ...props }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`spin ${className}`.trim()}
      {...props}
    >
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity="0.22" strokeWidth="2.5" />
      <path
        d="M21.5 12a9.5 9.5 0 0 0-9.5-9.5"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** X-style Community Notes Context Icon */
export function XContextNoteIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 2.25C6.615 2.25 2.25 6.615 2.25 12S6.615 21.75 12 21.75 21.75 17.385 21.75 12 17.385 2.25 12 2.25Zm0 4.5a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5Zm-1.1 4.5h2.2v6h-2.2v-6Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Crisp Quote Icon */
export function XQuoteIcon({ size = 18, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M10.4 7.5H6.2C5.26 7.5 4.5 8.26 4.5 9.2v4.2c0 .94.76 1.7 1.7 1.7h2.35c-.18 1.55-.92 2.66-2.32 3.4l.95 1.55c2.42-1.26 3.72-3.42 3.72-6.45V9.2c0-.94-.76-1.7-1.7-1.7h1.2Zm8.9 0h-4.2c-.94 0-1.7.76-1.7 1.7v4.2c0 .94.76 1.7 1.7 1.7h2.35c-.18 1.55-.92 2.66-2.32 3.4l.95 1.55c2.42-1.26 3.72-3.42 3.72-6.45V9.2c0-.94-.76-1.7-1.7-1.7h1.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Crisp Chevron Up (Floating Refresh Pill) */
export function XChevronUpIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 8.293l6.707 6.707-1.414 1.414L12 11.121l-5.293 5.293-1.414-1.414L12 8.293z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Crisp Horizontal Three Dots (What's Happening rows) */
export function XMoreDotsIcon({ size = 16, ...props }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="5" cy="12" r="1.8" fill="currentColor" />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" />
      <circle cx="19" cy="12" r="1.8" fill="currentColor" />
    </svg>
  );
}
