// The two loads sand and gitti are ordered in, drawn small: a tractor trolley and a dumper
export default function LoadIcon({ name, className = "h-7 w-12" }) {
  return (
    <svg viewBox="0 0 48 28" className={className} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {/dumper/i.test(name) ? (
        <>
          <path d="M8 7c3-4 7-4.5 10-2.5 3-2 7-.5 9 2.5" className="text-brand-600" />
          <path d="M4 7h26l-2.5 13h-21z" />
          <path d="M31 20V9h7l5 5.5V20" />
          <path d="M34.5 12.5h3l2.5 3h-5.5z" />
          <circle cx="11" cy="22.5" r="3" />
          <circle cx="20" cy="22.5" r="3" />
          <circle cx="38" cy="22.5" r="3" />
        </>
      ) : (
        <>
          <path d="M5.5 10c2.5-3.5 5.5-4 8-2.5 2.5-1.5 6-.5 8 2.5" className="text-brand-600" />
          <path d="M3 10h21v9H3z" />
          <path d="M24 18h5" />
          <path d="M29 16v-3h5l1-6h6v7h3v5" />
          <circle cx="13" cy="21.5" r="3" />
          <circle cx="34" cy="20" r="4.5" />
          <circle cx="43" cy="22" r="2.5" />
        </>
      )}
    </svg>
  );
}
