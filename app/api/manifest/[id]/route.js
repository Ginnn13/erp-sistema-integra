import { AppError, pool } from "../../../../lib/db.mjs";
import { csv, download, failure } from "../../../../lib/http.mjs";
import { session } from "../../../../lib/session.mjs";

export async function GET(request, { params }) {
  try {
    if ((await session(request))?.rol !== "Administrador") throw new AppError("Acceso reservado al administrador.", 403);
    const { id } = await params;
    if (!/^\d{1,10}$/.test(id) || Number(id) > 2147483647) throw new AppError("Servicio inválido.");
    const { rows } = await pool().query(`SELECT m.id_manifiesto AS "Manifiesto", m.id_servicio AS "Servicio",
      e.codigo_encomienda AS "Encomienda", e.peso_total_kg AS "Peso (kg)", o.nombre AS "Origen", d.nombre AS "Destino"
      FROM manifiesto_carga m JOIN servicio_encomienda se USING(id_servicio) JOIN vw_encomienda_resumen e USING(id_encomienda)
      JOIN sucursal o ON o.id_sucursal=e.id_sucursal_origen JOIN sucursal d ON d.id_sucursal=e.id_sucursal_destino
      WHERE m.id_servicio=$1 ORDER BY e.codigo_encomienda`, [id]);
    if (!rows.length) throw new AppError("No hay un manifiesto generado para este servicio.", 404);
    return download(csv(rows), "manifiesto-" + id + ".csv");
  } catch (error) {
    return failure(error);
  }
}
