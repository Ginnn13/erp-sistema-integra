import TrackingForm from "./tracking-form";

export const metadata = {title:"Rastreo de encomiendas"};

export default function Page() {
  return <section className="public-container public-subpage">
    <header className="public-page-heading">
      <h1>Rastrea tu encomienda</h1>
      <p>Escribe el código que aparece en tu guía para consultar el avance del envío.</p>
    </header>
    <TrackingForm />
  </section>;
}
