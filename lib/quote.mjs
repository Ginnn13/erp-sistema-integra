import { AppError } from "./db.mjs";

export async function quoteShipment(db,data) {
  if (data.origen === data.destino) throw new AppError("El origen y el destino deben ser distintos.");
  const {rows} = await db.query(`WITH weight AS (
    SELECT sum(greatest(peso,round(largo*ancho*alto/5000,2))) AS peso
    FROM json_to_recordset($3::json) AS p(peso numeric,largo numeric,ancho numeric,alto numeric)
  ) SELECT t.id_tarifa,t.precio,weight.peso FROM tarifa t CROSS JOIN weight
    JOIN sucursal o ON o.id_sucursal=t.id_sucursal_origen AND o.estado='activa'
    JOIN sucursal d ON d.id_sucursal=t.id_sucursal_destino AND d.estado='activa'
    WHERE t.id_sucursal_origen=$1 AND t.id_sucursal_destino=$2 AND t.estado='activa'
    AND t.vigente_desde <= (now() AT TIME ZONE 'America/Lima')::date
    AND COALESCE(t.vigente_hasta,'infinity') >= (now() AT TIME ZONE 'America/Lima')::date
    AND weight.peso BETWEEN t.peso_desde_kg AND t.peso_hasta_kg
    ORDER BY t.vigente_desde DESC,t.peso_desde_kg DESC,t.id_tarifa DESC LIMIT 1`,
  [data.origen,data.destino,JSON.stringify(data.paquetes)]);
  if (!rows.length) throw new AppError("No hay una tarifa vigente para el tramo y peso de los paquetes.");
  return rows[0];
}
