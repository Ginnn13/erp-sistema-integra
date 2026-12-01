"use client";

import { useEffect, useRef } from "react";

export function RecordPanel({title,print=false,onClose,children}) {
  const ref = useRef(null);
  useEffect(()=>{
    const dialog = ref.current;
    if (!dialog.open) dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className={print ? "record-panel print-panel" : "record-panel"} aria-label={title}
    onCancel={event=>{event.preventDefault();onClose();}} onClick={event=>{if(event.target===ref.current)onClose();}}>
    <section className="record-body">
      <div className="card-head panel-head"><h2>{title}</h2><button type="button" className="secondary" onClick={onClose}>Cerrar</button></div>
      {children}
    </section>
  </dialog>;
}

const labels = {
  fecha:"Fecha (Lima)", origen:"Origen", destino:"Destino", remitente:"Remitente", destinatario:"Destinatario",
  encomienda:"Encomienda", tipo:"Tipo", metodo:"Método", peso:"Peso facturable", estado:"Estado", importe:"Importe",
};

export function DocumentPrint({record}) {
  const data = Object.entries(labels).filter(([key])=>record[key] !== null && record[key] !== undefined);
  return <article className="print-document">
    <header className="document-head"><div><strong>Integra Envíos</strong><h3>{record.title}</h3></div><span>{record.numero}</span></header>
    <dl className="document-grid">{data.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{key==="importe"?"S/ ":""}{record[key]}{key==="peso"?" kg":""}</dd></div>)}</dl>
    {record.packages?.length > 0 && <table><caption>Paquetes</caption><thead><tr><th>Descripción</th><th>Peso real (kg)</th><th>Peso volumétrico (kg)</th></tr></thead>
      <tbody>{record.packages.map((item,index)=><tr key={index}><td>{item.descripcion}</td><td>{item.peso_kg}</td><td>{item.peso_volumetrico_kg}</td></tr>)}</tbody></table>}
    <button type="button" className="primary print-trigger" onClick={()=>window.print()}>Imprimir o guardar PDF</button>
  </article>;
}
