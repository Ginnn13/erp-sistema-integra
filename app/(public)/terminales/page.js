import Link from "next/link";
import { publicTerminals } from "../../../lib/public.mjs";

export const dynamic = "force-dynamic";
export const metadata = {title:"Terminales de atención"};

export default async function Page({searchParams}) {
  const {q} = await searchParams;
  const term = typeof q === "string" ? q.trim().slice(0,90) : "";
  const terminals = await publicTerminals(term).catch(()=>null);
  return <section className="public-container public-subpage">
    <header className="public-page-heading"><h1>Terminales de atención</h1><p>Busca una oficina para enviar o recoger una encomienda.</p></header>
    <form className="public-card public-filter" action="/terminales">
      <label>Terminal, departamento o distrito<input name="q" type="search" defaultValue={term} maxLength={90}/></label>
      <button className="primary">Buscar</button>{term && <Link href="/terminales">Limpiar</Link>}
    </form>
    {terminals === null ? <p className="public-card" role="alert">Los terminales no se pudieron cargar. Intenta nuevamente en unos minutos.</p> :
      terminals.length ? <div className="terminal-grid">{terminals.map(item=>{
        const number = item.telefono?.replace(/[^0-9+]/g,"");
        return <article className="public-card terminal-card" key={item.id}>
          <span>{item.departamento} · {item.distrito}</span><h2>{item.nombre}</h2><p>{item.direccion}</p>
          {number && <a href={"tel:"+number}>{item.telefono}</a>}
        </article>;
      })}</div> : <p className="public-card">No encontramos terminales para esta búsqueda.</p>}
  </section>;
}
