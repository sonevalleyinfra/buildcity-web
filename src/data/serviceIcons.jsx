// Construction service icons. One drawing style: 24px grid, navy outline, one brand-coloured detail.

const DETAIL = "text-brand-600";

const DRAWINGS = {
  construction: (
    <>
      <path d="M3 11.2 12 4l9 7.2" />
      <path d="M5.5 9.4V20h13V9.4" />
      <path className={DETAIL} stroke="currentColor" d="M9.8 20v-5.8h4.4V20" />
    </>
  ),
  architect: (
    <>
      <path d="M4 4.5V20h15.5z" />
      <path className={DETAIL} stroke="currentColor" d="M8 13.2V16h2.8z" />
      <path d="M4 9h1.8M4 13h1.8" />
    </>
  ),
  painting: (
    <>
      <rect x="3.5" y="3.5" width="14" height="5.5" rx="1.5" />
      <path d="M17.5 6.2h3v5.3H12V14" />
      <rect className={DETAIL} stroke="currentColor" x="10.2" y="14" width="3.6" height="6.5" rx="1.2" />
    </>
  ),
  electrical: (
    <>
      <path className={DETAIL} stroke="currentColor" d="M9 3v4.5M15 3v4.5" />
      <path d="M6 7.5h12v3.8a6 6 0 0 1-12 0z" />
      <path d="M12 17.3V21" />
    </>
  ),
  plumbing: (
    <>
      <path d="M3.5 9.5H13a5 5 0 0 1 5 5h-4a1 1 0 0 0-1-1H3.5z" />
      <path d="M9 9.5V5M6 5h6" />
      <path className={DETAIL} stroke="currentColor" d="M16 17.3c-1 1.3-1.5 2-1.5 2.7a1.5 1.5 0 0 0 3 0c0-.7-.5-1.4-1.5-2.7z" />
    </>
  ),
  concrete: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1.5" />
      <path d="M3 9.7h18M3 14.3h18" />
      <path className={DETAIL} stroke="currentColor" d="M9 5v4.7M15 9.7v4.6M9 14.3V19" />
    </>
  ),
  flooring: (
    <>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect className={DETAIL} stroke="currentColor" x="13" y="13" width="7" height="7" rx="1" />
    </>
  ),
  waterproofing: (
    <>
      <path d="M12 3 5 5.6v5.2c0 4.7 2.9 8 7 10.2 4.1-2.2 7-5.5 7-10.2V5.6z" />
      <path className={DETAIL} stroke="currentColor" d="M12 8.3c-1.6 2-2.4 3.1-2.4 4.3a2.4 2.4 0 0 0 4.8 0c0-1.2-.8-2.3-2.4-4.3z" />
    </>
  ),
};

export function renderServiceLogo(serviceId, className = "w-8 h-8") {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`text-navy-900 ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      {DRAWINGS[serviceId] || DRAWINGS.construction}
    </svg>
  );
}
