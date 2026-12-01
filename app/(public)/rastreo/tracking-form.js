"use client";

import { useState } from "react";

export default function TrackingForm() {
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const [result,setResult] = useState(null);
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    const codigo = String(new FormData(event.currentTarget).get("codigo") ?? "").trim().toUpperCase();
    setError("");
    setResult(null);
    if (!/^[A-Z0-9-]{4,20}$/.test(codigo)) {
      setError("Revisa el código de la guía. Usa de 4 a 20 letras, números o guiones.");
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/public/rastreo",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({codigo})});
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "No se pudo consultar la encomienda.");
      setResult(data.result);
    } catch (exception) { setError(exception.message); }
    finally { setBusy(false); }
  }
  return <div className="tracking-space">
    <form className="public-card track-form" onSubmit={submit}>
      <label htmlFor="track-code">Código de encomienda</label>
      <div className="track-control"><input id="track-code" name="codigo" required maxLength={20} minLength={4} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
        <button className="primary" disabled={busy}>{busy?"Consultando…":"Rastrear envío"}</button></div>
      {error && <p role="alert" className="inline-error">{error}</p>}
    </form>
    {result && <section className="public-card track-result" aria-live="polite">
      <div className="track-summary"><div><h2>{result.codigo}</h2><p>{result.origen} <span aria-hidden="true">→</span><span className="sr-only"> a </span> {result.destino}</p></div>
        {result.eventos[0] && <strong className="track-state">{result.eventos[0].estado}</strong>}</div>
      <h3>Movimientos</h3>
      {result.eventos.length ? <ol className="track-events">
        {result.eventos.map(item=><li key={item.id}><strong>{item.estado}</strong><span>{item.sucursal} · {item.fecha}</span></li>)}
      </ol> : <p>Todavía no hay movimientos registrados.</p>}
    </section>}
  </div>;
}
