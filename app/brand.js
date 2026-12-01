import Link from "next/link";

export function Brand({href="/",onClick}) {
  return <Link className="integra-brand" href={href} onClick={onClick} aria-label="Integra Envíos, inicio">
    <span className="integra-symbol" aria-hidden="true"><i/><i/><i/></span>
    <span>Integra<span className="integra-brand-accent"> Envíos</span></span>
  </Link>;
}
