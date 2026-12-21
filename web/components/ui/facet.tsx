/** A small fold from the NotaPF mark. It replaces icon tiles and bullets on the landing. */
export function Facet({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-[9px] w-[13px] shrink-0 bg-accent [clip-path:polygon(0_100%,25%_0,100%_0,75%_100%)] ${className}`}
    />
  );
}
