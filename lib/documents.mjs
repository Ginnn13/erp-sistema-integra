import { AppError, pool } from "./db.mjs";
import { canView } from "./forms.mjs";

export async function readDocument(type,id,user) {
  if (!canView("documentos",user)) throw new AppError("No tienes acceso a los documentos.",user ? 403 : 401);
  if (type === "guia") {
    if (!/^[A-Za-z0-9-]{4,20}$/.test(id ?? "")) throw new AppError("Código de guía inválido.");
    const {rows} = await pool().query(`SELECT e.id_encomienda AS id,e.codigo_encomienda AS numero, orig.nombre AS origen,dest.nombre AS destino,
      COALESCE(j.razon_social,n.nombres || ' ' || n.apellidos) AS remitente,
      COALESCE(jd.razon_social,nd.nombres || ' ' || nd.apellidos) AS destinatario,
      to_char(e.fecha_registro AT TIME ZONE 'America/Lima','DD/MM/YYYY HH24:MI') AS fecha,
      e.monto_total AS importe,e.peso_total_kg AS peso,e.estado_actual AS estado
      FROM vw_encomienda_resumen e
      JOIN sucursal orig ON orig.id_sucursal=e.id_sucursal_origen JOIN sucursal dest ON dest.id_sucursal=e.id_sucursal_destino
      LEFT JOIN cliente_juridico j ON j.id_cliente=e.id_remitente LEFT JOIN cliente_natural n ON n.id_cliente=e.id_remitente
      LEFT JOIN cliente_juridico jd ON jd.id_cliente=e.id_destinatario LEFT JOIN cliente_natural nd ON nd.id_cliente=e.id_destinatario
      WHERE e.codigo_encomienda=$1`,[id]);
    if (!rows.length) throw new AppError("No se encontró la guía.",404);
    const {rows:packages} = await pool().query(`SELECT descripcion,peso_kg,peso_volumetrico_kg FROM paquete WHERE id_encomienda=$1 ORDER BY id_paquete`,[rows[0].id]);
    return { title:"Guía de encomienda", ...rows[0], packages };
  }
  if (type !== "pago" || !/^[1-9]\d{0,9}$/.test(id ?? "") || Number(id)>2147483647) throw new AppError("Comprobante inválido.");
  const {rows} = await pool().query(`SELECT p.numero_comprobante AS numero,p.tipo_comprobante AS tipo,p.metodo_pago AS metodo,
    p.estado_pago AS estado,p.monto AS importe,e.codigo_encomienda AS encomienda,
    to_char(p.fecha_pago AT TIME ZONE 'America/Lima','DD/MM/YYYY HH24:MI') AS fecha
    FROM pago p JOIN encomienda e USING(id_encomienda) WHERE p.id_pago=$1 AND p.numero_comprobante IS NOT NULL`,[id]);
  if (!rows.length) throw new AppError("No se encontró el comprobante.",404);
  return { title:"Comprobante interno de pago", ...rows[0] };
}
