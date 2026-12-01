import { pool } from "./db.mjs";

export async function publicTerminals(query="") {
  const {rows} = await pool().query(
    "SELECT s.id_sucursal AS id,s.nombre,s.direccion,s.telefono,u.departamento,u.distrito " +
    "FROM sucursal s JOIN ubigeo u USING(codigo_ubigeo) WHERE s.estado='activa' " +
    "AND ($1::text='' OR strpos(lower(s.nombre || ' ' || u.departamento || ' ' || u.distrito),lower($1))>0) " +
    "ORDER BY u.departamento,s.nombre,s.id_sucursal",[query],
  );
  return rows;
}

export async function publicDepartures(origin,destination) {
  const parse = value=>/^[1-9]\d{0,9}$/.test(value ?? "") && Number(value)<=2147483647 ? Number(value) : null;
  const {rows} = await pool().query(
    "SELECT o.nombre AS origen,d.nombre AS destino," +
    "to_char(s.fecha_hora_salida AT TIME ZONE 'America/Lima','DD/MM/YYYY HH24:MI') AS salida," +
    "to_char(s.fecha_hora_llegada_estimada AT TIME ZONE 'America/Lima','DD/MM/YYYY HH24:MI') AS llegada " +
    "FROM servicio_transporte s JOIN estado_servicio es USING(id_estado_servicio) JOIN ruta r USING(id_ruta) " +
    "JOIN sucursal o ON o.id_sucursal=r.id_sucursal_origen JOIN sucursal d ON d.id_sucursal=r.id_sucursal_destino " +
    "WHERE es.nombre='programado' AND s.fecha_hora_salida>=now() AND o.estado='activa' AND d.estado='activa' " +
    "AND EXISTS (SELECT 1 FROM asignacion_recurso a JOIN vehiculo v USING(id_vehiculo) JOIN conductor c USING(id_conductor) " +
    "WHERE a.id_servicio=s.id_servicio AND a.activo AND v.estado='activo' AND c.estado='activo') " +
    "AND ($1::int IS NULL OR o.id_sucursal=$1) AND ($2::int IS NULL OR d.id_sucursal=$2) " +
    "ORDER BY s.fecha_hora_salida,s.id_servicio LIMIT 50",[parse(origin),parse(destination)],
  );
  return rows;
}
