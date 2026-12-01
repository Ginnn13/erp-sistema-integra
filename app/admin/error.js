"use client";

export default function PanelError({reset}) {
  return <main className="panel-loading"><section className="card"><h1>El panel no está disponible</h1>
    <p>Revisa la conexión e inténtalo de nuevo.</p><button className="primary" onClick={reset}>Reintentar</button>
    <a href="/">Volver al sitio público</a></section></main>;
}
