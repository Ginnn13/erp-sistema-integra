import Link from "next/link";

export default function Home() {
  return <>
    <section className="public-hero">
      <div className="public-container public-hero-inner">
        <div className="public-hero-copy">
          <h1>Transporte y encomiendas entre ciudades.</h1>
          <p>Consulta el estado de tu envío, encuentra un terminal y revisa las próximas salidas.</p>
          <Link className="public-cta" href="/rastreo">Rastrear mi envío <span aria-hidden="true">→</span></Link>
        </div>
      </div>
    </section>
    <section className="public-container public-services">
      <h2>Gestiona tu viaje o envío</h2>
      <div className="public-service-grid">
        <article><h3>Rastreo de encomiendas</h3><p>Usa el código de tu guía para consultar el estado y los movimientos del envío.</p><Link href="/rastreo">Consultar envío <span aria-hidden="true">→</span></Link></article>
        <article><h3>Terminales de atención</h3><p>Encuentra la dirección de tu terminal de origen o destino.</p><Link href="/terminales" prefetch={false}>Ver terminales <span aria-hidden="true">→</span></Link></article>
        <article><h3>Salidas programadas</h3><p>Consulta los próximos horarios publicados por origen y destino.</p><Link href="/salidas" prefetch={false}>Ver próximas salidas <span aria-hidden="true">→</span></Link></article>
      </div>
    </section>
  </>;
}
