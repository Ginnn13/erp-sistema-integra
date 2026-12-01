import { pool } from "./db.mjs";
import { canRun, forms, screens } from "./forms.mjs";

const routeName = "o.nombre || ' → ' || d.nombre";
const routes = "JOIN sucursal o ON o.id_sucursal = r.id_sucursal_origen JOIN sucursal d ON d.id_sucursal = r.id_sucursal_destino";
const trip = `FROM servicio_transporte s JOIN ruta r USING(id_ruta) ${routes} JOIN estado_servicio es USING(id_estado_servicio)`;
const origin = "JOIN sucursal o ON o.id_sucursal = e.id_sucursal_origen JOIN sucursal d ON d.id_sucursal = e.id_sucursal_destino";
const client = "FROM cliente c LEFT JOIN cliente_natural n USING(id_cliente) LEFT JOIN cliente_juridico j USING(id_cliente)";
const clientName = "COALESCE(j.razon_social, n.nombres || ' ' || n.apellidos)";
const driverScope = `EXISTS (SELECT 1 FROM asignacion_recurso a JOIN conductor c USING(id_conductor)
  WHERE a.id_servicio = s.id_servicio AND c.id_usuario = $1 AND a.activo)`;
const shipmentScope = `EXISTS (SELECT 1 FROM servicio_encomienda se JOIN asignacion_recurso a USING(id_servicio)
  JOIN conductor c USING(id_conductor) WHERE se.id_encomienda=e.id_encomienda AND se.activo AND a.activo AND c.id_usuario=$1)`;
const lima = col => `to_char(${col} AT TIME ZONE 'America/Lima', 'DD/MM/YYYY HH24:MI')`;
const tables = {
  cuentas: ["Usuarios", `SELECT u.nombre AS "Nombre", u.apellido AS "Apellido", u.correo AS "Correo", r.nombre AS "Rol", u.estado AS "Estado"
    FROM usuario u JOIN rol r USING(id_rol) WHERE ($1::int IS NULL OR u.id_usuario = $1) ORDER BY u.nombre`],
  terminales: ["Terminales", `SELECT s.id_sucursal AS "_id", 'terminal' AS "_edit", s.nombre AS "Terminal", u.departamento AS "Departamento", u.distrito AS "Distrito", s.direccion AS "Dirección", s.estado AS "Estado"
    FROM sucursal s JOIN ubigeo u USING(codigo_ubigeo) ORDER BY s.nombre,s.id_sucursal`],
  tarifas: ["Tarifas", `SELECT t.id_tarifa AS "_id", 'tarifa' AS "_edit", ${routeName} AS "Tramo", t.peso_desde_kg AS "Desde (kg)", t.peso_hasta_kg AS "Hasta (kg)", t.precio AS "S/", t.vigente_desde::text AS "Vigente desde", t.vigente_hasta::text AS "Hasta", t.estado AS "Estado"
    FROM tarifa t JOIN sucursal o ON o.id_sucursal=t.id_sucursal_origen JOIN sucursal d ON d.id_sucursal=t.id_sucursal_destino ORDER BY t.vigente_desde DESC,t.id_tarifa DESC`],
  clientes: ["Directorio", `SELECT c.id_cliente AS "_id", CASE WHEN c.tipo_cliente='N' THEN 'natural' ELSE 'empresa' END AS "_edit", ${clientName} AS "Cliente", COALESCE(n.numero_documento, j.ruc) AS "Documento", c.telefono AS "Teléfono", c.correo AS "Correo", c.estado AS "Estado"
    ${client} ORDER BY c.id_cliente DESC`],
  encomiendas: ["Encomiendas", `SELECT e.codigo_encomienda AS "Código", ${routeName} AS "Tramo", e.peso_total_kg AS "Peso (kg)", e.monto_total AS "S/", e.estado_actual AS "Estado"
    FROM vw_encomienda_resumen e ${origin} ORDER BY e.id_encomienda DESC`],
  guias: ["Guías de envío", `SELECT e.codigo_encomienda AS "Guía", ${routeName} AS "Tramo", ${lima("e.fecha_registro")} AS "Registro", e.peso_total_kg AS "Peso (kg)", e.estado_actual AS "Estado"
    FROM vw_encomienda_resumen e ${origin} ORDER BY e.id_encomienda DESC`],
  pagos: ["Comprobantes", `SELECT p.id_pago AS "_document", e.codigo_encomienda AS "Encomienda", p.numero_comprobante AS "Número", p.tipo_comprobante AS "Tipo", p.metodo_pago AS "Método", p.monto AS "S/", p.estado_pago AS "Estado"
    FROM pago p JOIN encomienda e USING(id_encomienda) ORDER BY p.id_pago DESC`],
  viajes: ["Salidas programadas", `SELECT s.id_servicio AS "Servicio", ${routeName} AS "Trayecto", ${lima("s.fecha_hora_salida")} AS "Salida", ${lima("s.fecha_hora_llegada_estimada")} AS "Llegada estimada",
    v.capacidad_asientos - COUNT(p.id_pasaje) AS "Asientos libres" ${trip}
    LEFT JOIN asignacion_recurso a ON a.id_servicio=s.id_servicio AND a.activo LEFT JOIN vehiculo v USING(id_vehiculo)
    LEFT JOIN pasaje p ON p.id_servicio=s.id_servicio AND p.estado IN ('reservado','emitido','embarcado')
    WHERE es.nombre='programado' AND s.fecha_hora_salida > now()
    GROUP BY s.id_servicio, o.nombre, d.nombre, v.capacidad_asientos ORDER BY s.fecha_hora_salida`],
  ocupacion: ["Asientos ocupados", `SELECT s.id_servicio AS "Servicio", p.asiento AS "Asiento", p.estado AS "Estado"
    FROM servicio_transporte s JOIN estado_servicio es USING(id_estado_servicio) JOIN pasaje p USING(id_servicio)
    WHERE es.nombre='programado' AND s.fecha_hora_salida > now() AND p.estado IN ('reservado','emitido','embarcado')
    ORDER BY s.fecha_hora_salida,p.asiento`],
  pasajes: ["Pasajes", `SELECT p.id_pasaje AS "Pasaje", p.id_servicio AS "Servicio", p.nombre_pasajero AS "Pasajero", p.asiento AS "Asiento", p.precio AS "S/", p.estado AS "Estado"
    FROM pasaje p ORDER BY p.id_pasaje DESC`],
  asignaciones: ["Recursos por servicio", `SELECT a.id_servicio AS "Servicio", v.placa AS "Vehículo", c.nombres || ' ' || c.apellidos AS "Conductor", ${lima("a.fecha_hora_asignacion")} AS "Asignado", CASE WHEN a.activo THEN 'Activa' ELSE 'Cerrada' END AS "Asignación"
    FROM asignacion_recurso a JOIN vehiculo v USING(id_vehiculo) JOIN conductor c USING(id_conductor) ORDER BY a.id_asignacion DESC`],
  carga: ["Carga por servicio", `SELECT s.id_servicio AS "Servicio", e.codigo_encomienda AS "Código", e.peso_total_kg AS "Peso (kg)", e.estado_actual AS "Estado"
    FROM servicio_encomienda s JOIN vw_encomienda_resumen e USING(id_encomienda) ORDER BY s.fecha_hora_asignacion DESC`],
  manifiestos: ["Manifiestos", `SELECT m.id_manifiesto AS "Manifiesto", m.id_servicio AS "Servicio", ${lima("m.fecha_hora_generacion")} AS "Generación"
    FROM manifiesto_carga m ORDER BY m.id_manifiesto DESC`],
  vehiculos: ["Vehículos", `SELECT v.id_vehiculo AS "_id", 'vehiculo' AS "_edit", v.placa AS "Placa", t.nombre AS "Tipo", v.marca AS "Marca", v.modelo AS "Modelo", v.capacidad_carga_kg AS "Carga (kg)", v.capacidad_asientos AS "Asientos", v.estado AS "Estado"
    FROM vehiculo v JOIN tipo_vehiculo t USING(id_tipo_vehiculo) ORDER BY v.placa`],
  conductores: ["Conductores", `SELECT c.id_conductor AS "_id", 'conductor' AS "_edit", c.nombres || ' ' || c.apellidos AS "Conductor", c.numero_licencia AS "Licencia", cl.codigo AS "Categoría", c.estado AS "Estado"
    FROM conductor c JOIN categoria_licencia cl USING(id_categoria_licencia) ORDER BY c.apellidos,c.id_conductor`],
  rutas: ["Rutas", `SELECT r.id_ruta AS "_id", 'ruta' AS "_edit", r.id_ruta AS "Ruta", ${routeName} AS "Trayecto", r.distancia_km AS "Distancia (km)", r.tiempo_estimado_min AS "Duración (min)", r.estado AS "Estado"
    FROM ruta r ${routes} ORDER BY r.id_ruta DESC`],
  paradas: ["Paradas intermedias", `SELECT p.id_parada AS "_id", 'parada' AS "_edit", p.id_ruta AS "Ruta", p.orden AS "Orden", p.nombre_parada AS "Parada", p.tiempo_estimado_min AS "Tiempo (min)"
    FROM parada_ruta p ORDER BY p.id_ruta, p.orden`],
  servicios: ["Servicios", `SELECT s.id_servicio AS "Servicio", ${routeName} AS "Trayecto", ${lima("s.fecha_hora_salida")} AS "Salida", ${lima("s.fecha_hora_llegada_estimada")} AS "Llegada estimada", es.nombre AS "Estado"
    ${trip} WHERE ($1::int IS NULL OR ${driverScope}) ORDER BY s.fecha_hora_salida DESC,s.id_servicio DESC`],
  bitacora: ["Bitácora de transporte", `SELECT ${lima("fecha_hora")} AS "Fecha", tipo_entidad AS "Entidad", id_registro AS "Registro", tipo_operacion AS "Operación", detalle AS "Detalle"
    FROM bitacora_transporte ORDER BY id_bitacora DESC`],
  indicadores: ["Indicadores", `SELECT (SELECT count(*)::int FROM encomienda) AS "Encomiendas", (SELECT count(*)::int FROM servicio_transporte s JOIN estado_servicio es USING(id_estado_servicio) WHERE es.nombre = 'en curso') AS "Servicios en ruta", (SELECT count(*)::int FROM entrega) AS "Entregas confirmadas", (SELECT count(*)::int FROM entrega_fallida f WHERE NOT EXISTS (SELECT 1 FROM tratamiento_fallo t WHERE t.id_entrega_fallida=f.id_entrega_fallida)) AS "Incidencias pendientes"`],
  actividad: ["Entregas de los últimos 7 días", `WITH local_days AS (
    SELECT (now() AT TIME ZONE 'America/Lima')::date - n AS day FROM generate_series(0,6) AS n
  ) SELECT to_char(day,'YYYY-MM-DD') AS "Día", count(e.id_entrega)::int AS "Entregas" FROM local_days
    LEFT JOIN entrega e ON e.fecha_hora_entrega >= (day::timestamp AT TIME ZONE 'America/Lima')
      AND e.fecha_hora_entrega < ((day+1)::timestamp AT TIME ZONE 'America/Lima')
    GROUP BY day ORDER BY day`],
  eventos: ["Historial operativo", `SELECT h.id_evento AS "Evento", e.codigo_encomienda AS "Código", es.nombre AS "Estado", s.nombre AS "Terminal", ${lima("h.fecha_hora")} AS "Fecha", h.observacion AS "Observación", h.motivo_anulacion AS "Anulación"
    FROM evento_seguimiento h JOIN encomienda e USING(id_encomienda) JOIN estado_encomienda es USING(id_estado) JOIN sucursal s USING(id_sucursal) ORDER BY h.id_evento DESC`],
  incidencias: ["Incidencias", `SELECT f.id_entrega_fallida AS "Incidencia", e.codigo_encomienda AS "Código", f.numero_intento AS "Intento", m.nombre AS "Motivo", COALESCE(t.tipo_accion, 'pendiente') AS "Resolución", t.nueva_fecha_entrega::text AS "Reprogramación"
    FROM entrega_fallida f JOIN encomienda e USING(id_encomienda) JOIN motivo_fallo m USING(id_motivo) LEFT JOIN tratamiento_fallo t USING(id_entrega_fallida)
    WHERE ($1::int IS NULL OR ${shipmentScope}) ORDER BY f.id_entrega_fallida DESC`],
};

const options = {
  usuarios: "SELECT id_usuario AS value, nombre || ' ' || apellido || ' · ' || correo AS label FROM usuario ORDER BY nombre",
  cuentasConductor: "SELECT u.id_usuario AS value, u.nombre || ' ' || u.apellido AS label FROM usuario u JOIN rol r USING(id_rol) WHERE r.nombre = 'Conductor' AND u.estado = 'activo' AND NOT EXISTS (SELECT FROM conductor c WHERE c.id_usuario=u.id_usuario) ORDER BY u.nombre",
  roles: "SELECT id_rol AS value, nombre AS label FROM rol WHERE estado='activo' ORDER BY nombre",
  ubicaciones: "SELECT codigo_ubigeo AS value, codigo_ubigeo || ' · ' || distrito AS label FROM ubigeo ORDER BY distrito",
  sucursales: "SELECT id_sucursal AS value, nombre AS label FROM sucursal WHERE estado='activa' ORDER BY nombre",
  personas: `SELECT c.id_cliente AS value, ${clientName} || ' · ' || COALESCE(n.numero_documento,j.ruc) AS label ${client} WHERE c.estado='activo' ORDER BY ${clientName}`,
  envios: `SELECT e.id_encomienda AS value, e.codigo_encomienda || ' · ' || COALESCE(e.estado_actual,'Sin estado') AS label
    FROM vw_encomienda_resumen e WHERE ($1::int IS NULL OR ${shipmentScope}) ORDER BY e.id_encomienda DESC`,
  tickets: "SELECT id_pasaje AS value, id_pasaje || ' · ' || nombre_pasajero || ' · ' || estado AS label FROM pasaje WHERE estado IN ('reservado','emitido','postergado') ORDER BY id_pasaje DESC",
  tipos: "SELECT id_tipo_vehiculo AS value, nombre AS label FROM tipo_vehiculo WHERE estado='activo' ORDER BY nombre",
  categorias: "SELECT id_categoria_licencia AS value, codigo AS label FROM categoria_licencia WHERE estado='activo' ORDER BY codigo",
  unidades: "SELECT id_vehiculo AS value, placa || ' · ' || marca AS label FROM vehiculo WHERE estado='activo' ORDER BY placa",
  choferes: "SELECT id_conductor AS value, nombres || ' ' || apellidos AS label FROM conductor WHERE estado='activo' ORDER BY apellidos",
  trayectos: `SELECT r.id_ruta AS value, ${routeName} AS label FROM ruta r ${routes} WHERE r.estado='activa' ORDER BY o.nombre, d.nombre`,
  programados: `SELECT s.id_servicio AS value, s.id_servicio || ' · ' || ${routeName} || ' · ' || ${lima("s.fecha_hora_salida")} AS label ${trip}
    WHERE es.nombre='programado' AND s.fecha_hora_salida > now() ORDER BY s.fecha_hora_salida`,
  vendibles: `SELECT s.id_servicio AS value, s.id_servicio || ' · ' || ${routeName} || ' · ' || ${lima("s.fecha_hora_salida")} AS label,
    v.capacidad_asientos AS asientos, ARRAY(SELECT p.asiento FROM pasaje p WHERE p.id_servicio=s.id_servicio AND p.estado IN ('reservado','emitido','embarcado')) AS ocupados
    ${trip} JOIN asignacion_recurso a ON a.id_servicio=s.id_servicio AND a.activo JOIN vehiculo v USING(id_vehiculo)
    WHERE es.nombre='programado' AND s.fecha_hora_salida>now() AND v.estado='activo' AND v.capacidad_asientos>0 ORDER BY s.fecha_hora_salida`,
  operables: `SELECT s.id_servicio AS value, s.id_servicio || ' · ' || ${routeName} || ' · ' || es.nombre AS label ${trip}
    WHERE es.nombre IN ('programado','en curso') AND ($1::int IS NULL OR ${driverScope}) ORDER BY s.fecha_hora_salida`,
  estados: "SELECT id_estado AS value, nombre AS label FROM estado_encomienda WHERE nombre IN ('En tránsito','En sucursal de destino','En reparto') ORDER BY id_estado",
  eventosActivos: `SELECT h.id_evento AS value, e.codigo_encomienda || ' · ' || es.nombre || ' · ' || ${lima("h.fecha_hora")} AS label
    FROM evento_seguimiento h JOIN encomienda e USING(id_encomienda) JOIN estado_encomienda es USING(id_estado)
    WHERE NOT h.anulado AND es.nombre IN ('En tránsito','En sucursal de destino','En reparto') ORDER BY h.id_evento DESC`,
  motivos: "SELECT id_motivo AS value, nombre AS label FROM motivo_fallo WHERE estado='activo' ORDER BY nombre",
  fallosPendientes: `SELECT f.id_entrega_fallida AS value, e.codigo_encomienda || ' · Intento ' || f.numero_intento AS label
    FROM entrega_fallida f JOIN encomienda e USING(id_encomienda) WHERE NOT EXISTS (SELECT FROM tratamiento_fallo t WHERE t.id_entrega_fallida=f.id_entrega_fallida) ORDER BY f.id_entrega_fallida DESC`,
};

const pageSize = 12;
const fixed = new Set(["indicadores", "actividad"]);
function datasetKeys(screen,user) {
  if (screen === "inicio") {
    if (user?.rol === "Administrador") return ["indicadores","actividad","viajes","encomiendas"];
    if (user?.rol === "Vendedor") return ["encomiendas","viajes"];
    if (user?.rol === "Conductor") return ["servicios","incidencias"];
    return [];
  }
  return screens[screen][1].filter(key => key !== "bitacora" || user.rol === "Administrador");
}

export async function readDataset(screen,key,user,filters = {}) {
  if (!datasetKeys(screen,user).includes(key)) return null;
  const [title,query] = tables[key];
  const params = key === "cuentas" ? [user.rol === "Administrador" ? null : user.id] :
    ["servicios","incidencias"].includes(key) ? [user.rol === "Conductor" ? user.id : null] : [];
  const page = filters.page ?? 1;
  let sql = query;
  if (!fixed.has(key)) {
    const q = String(filters.term ?? "").trim();
    const state = String(filters.state ?? "");
    const start = params.length + 1;
    sql = `WITH source AS (SELECT entries.*, row_number() OVER () AS "_row" FROM (${query}) entries)
      SELECT * FROM source
      WHERE ($${start}::text = '' OR EXISTS (
        SELECT 1 FROM jsonb_each_text(to_jsonb(source) - '_id' - '_edit' - '_row' - '_document') item
        WHERE strpos(lower(item.value),lower($${start})) > 0
      )) AND ($${start+1}::text = '' OR COALESCE(to_jsonb(source)->>'Estado',to_jsonb(source)->>'Resolución') = $${start+1})
      ORDER BY "_row" LIMIT ${pageSize+1} OFFSET $${start+2}`;
    params.push(q,state,(page-1)*pageSize);
  }
  const { rows, fields } = await pool().query(sql,params);
  const columns = fields.map(field=>field.name).filter(name=>!name.startsWith("_"));
  return { key,title,columns,page,more:!fixed.has(key) && rows.length > pageSize,
    rows:rows.slice(0,pageSize).map(({_row,...row})=>row) };
}

export async function readScreen(screen, user) {
  const actions = screens[screen]?.[2] ?? [];
  const keys = datasetKeys(screen,user);
  const selectKeys = [...new Set(actions.filter(action => canRun(action, user)).flatMap(action =>
    Object.values(forms[action][1]).flatMap(field => field.items ?? [])))];
  const reads = keys.map(key => readDataset(screen,key,user));
  const choices = selectKeys.map(async key => [
    key, (await pool().query(options[key] + " LIMIT 500", ["operables", "envios"].includes(key) ? [user.rol === "Conductor" ? user.id : null] : [])).rows,
  ]);
  const [datasets, choicesByKey] = await Promise.all([Promise.all(reads), Promise.all(choices)]);
  return { datasets, options: Object.fromEntries(choicesByKey) };
}

export async function track(code) {
  const { rows } = await pool().query(
    `SELECT e.codigo_encomienda AS codigo, o.nombre AS origen, d.nombre AS destino,
      COALESCE((SELECT json_agg(hist ORDER BY hist."orden" DESC, hist."id" DESC) FROM (
        SELECT h.id_evento AS id, h.fecha_hora AS orden, ${lima("h.fecha_hora")} AS fecha, es.nombre AS estado, s.nombre AS sucursal
        FROM evento_seguimiento h JOIN estado_encomienda es USING(id_estado) JOIN sucursal s USING(id_sucursal)
        WHERE h.id_encomienda=e.id_encomienda AND NOT h.anulado
        ORDER BY h.fecha_hora DESC,h.id_evento DESC LIMIT 100
      ) hist), '[]') AS eventos FROM encomienda e ${origin} WHERE e.codigo_encomienda = $1`, [code.toUpperCase()],
  );
  return rows[0];
}
