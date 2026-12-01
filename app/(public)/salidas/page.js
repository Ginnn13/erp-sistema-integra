import Link from "next/link";
import { publicDepartures,publicTerminals } from "../../../lib/public.mjs";

export const dynamic = "force-dynamic";
export const metadata = {title:"Próximas salidas"};

export default async function Page({searchParams}) {
  const params = await searchParams;
  const origin = typeof params.origen === "string" ? params.origen : "";
  const destination = typeof params.destino === "string" ? params.destino : "";
  const data = await Promise.all([publicTerminals(),publicDepartures(origin,destination)]).catch(()=>null);
  return <section className="public-container public-subpage">
    <header className="public-page-heading"><h1>Próximas salidas</h1><p>Consulta los horarios programados. Todas las horas corresponden a Lima.</p></header>
    {!data ? <p className="public-card" role="alert">Los horarios no se pudieron cargar. Intenta nuevamente en unos minutos.</p> : <>
      <form className="public-card public-filter" action="/salidas">
        {[["origen","Origen",origin],["destino","Destino",destination]].map(([key,label,value])=><label key={key}>{label}
          <select name={key} defaultValue={value}><option value="">Todos los terminales</option>
            {data[0].map(item=><option key={item.id} value={item.id}>{item.nombre}</option>)}
          </select></label>)}
        <button className="primary">Consultar</button>{(origin||destination) && <Link href="/salidas">Limpiar</Link>}
      </form>
      {data[1].length ? <section className="public-card" aria-label="Horarios disponibles"><div className="table-wrap" tabIndex={0} role="region" aria-label="Tabla de salidas">
        <table><thead><tr><th scope="col">Trayecto</th><th scope="col">Salida</th><th scope="col">Llegada estimada</th></tr></thead>
          <tbody>{data[1].map((trip,index)=><tr key={index}><td>{trip.origen} → {trip.destino}</td><td>{trip.salida}</td><td>{trip.llegada}</td></tr>)}</tbody>
        </table>
      </div></section> : <p className="public-card">No hay salidas próximas para esta búsqueda.</p>}
    </>}
  </section>;
}
