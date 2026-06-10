interface BrandProps {
  compact?: boolean;
}

export function Brand({ compact = false }: BrandProps) {
  return (
    <div className={`brand ${compact ? "brand--compact" : ""}`} aria-label="Exilium Browser">
      <img src="./exilium-mark.svg" alt="" className="brand__mark" />
      {!compact && (
        <div className="brand__wordmark">
          <svg viewBox="0 0 142 26" role="img" aria-label="Exilium">
            <path d="M0 2h17v5H6v4h9v5H6v4h11v5H0V2Z" />
            <path d="M20 2h7l5 7 5-7h7l-9 11 9 12h-7l-5-8-5 8h-7l9-12-9-11Z" />
            <path d="M48 2h6v23h-6V2Z" />
            <path d="M59 2h6v18h11v5H59V2Z" />
            <path d="M80 2h6v23h-6V2Z" />
            <path d="M91 2h6v14c0 3 1.5 4.5 4.5 4.5s4.5-1.5 4.5-4.5V2h6v14.5c0 6-4 9.2-10.5 9.2S91 22.5 91 16.5V2Z" />
            <path d="M117 2h7l5.5 9 5.5-9h7v23h-6V11l-6.5 10-6.5-10v14h-6V2Z" />
          </svg>
          <span>BROWSER</span>
        </div>
      )}
    </div>
  );
}
