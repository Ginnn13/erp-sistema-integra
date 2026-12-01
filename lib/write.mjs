import { randomBytes, randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { AppError, transaction } from "./db.mjs";
import { quoteShipment } from "./quote.mjs";

const requireThat = (condition, message, status) => {
  if (!condition) throw new AppError(message, status);
};
const code = prefix => prefix + "-" + randomBytes(8).toString("hex").toUpperCase();
const first = async (db, sql, params) => (await db.query(sql, params)).rows[0];

async function addEvent(db, shipment, state, branch, user, note) {
  const result = await db.query(
    `INSERT INTO evento_seguimiento (id_encomienda,id_estado,id_sucursal,id_usuario,observacion,fecha_hora)
     SELECT $1,id_estado,$3,$4,$5,clock_timestamp() FROM estado_encomienda WHERE nombre=$2`, [shipment,state,branch,user,note],
  );
  requireThat(result.rowCount, "Falta el catálogo de estados de encomienda.", 503);
}
async function auditI(db, user, shipment, operation, detail) {
  await db.query(`INSERT INTO bitacora (id_usuario,id_encomienda,tipo_operacion,resultado,detalle)
    VALUES ($1,$2,$3,'exitoso',$4)`, [user,shipment,operation,detail]);
}
async function auditK(db, user, entity, record, operation, detail) {
  await db.query(`INSERT INTO bitacora_transporte (id_usuario,tipo_entidad,id_registro,tipo_operacion,detalle)
    VALUES ($1,$2,$3,$4,$5)`, [user,entity,record,operation,detail]);
}
async function service(db, id) {
  const row = await first(db, `SELECT s.*, es.nombre AS estado, r.id_sucursal_origen AS origen, r.id_sucursal_destino AS destino
    FROM servicio_transporte s JOIN estado_servicio es USING(id_estado_servicio) JOIN ruta r USING(id_ruta)
    WHERE s.id_servicio=$1 FOR UPDATE OF s`, [id]);
  requireThat(row, "El servicio no existe.", 404);
  return row;
}
async function shipment(db, value, byCode = false) {
  const row = await first(db, `SELECT e.* FROM encomienda e WHERE ${byCode ? "codigo_encomienda" : "id_encomienda"}=$1 FOR UPDATE`,
    [byCode ? value.toUpperCase() : value]);
  requireThat(row, "La encomienda no existe.", 404);
  row.estado = (await first(db, "SELECT estado_actual FROM vw_encomienda_resumen WHERE id_encomienda=$1", [row.id_encomienda])).estado_actual;
  return row;
}

const activeShipment = item => requireThat(!["Entregada","Anulada"].includes(item.estado), "La encomienda ya está cerrada.");
const deliverable = item => requireThat(["En sucursal de destino","En reparto","Reprogramada"].includes(item.estado),
  "La encomienda debe estar en el destino o en reparto.");
async function checkDriver(db, user, item) {
  if (user.rol !== "Conductor") return;
  requireThat(await first(db, `SELECT 1 FROM servicio_encomienda se
    JOIN asignacion_recurso a USING(id_servicio) JOIN conductor c USING(id_conductor)
    JOIN servicio_transporte s USING(id_servicio) JOIN estado_servicio es USING(id_estado_servicio)
    WHERE se.id_encomienda=$1 AND c.id_usuario=$2 AND a.activo AND se.activo AND es.nombre IN ('en curso','finalizado')`,
    [item.id_encomienda,user.id]), "La encomienda no pertenece a tus servicios.", 403);
}
const digits = (doc, type) => requireThat(type !== "DNI" || /^\d{8}$/.test(doc), "El DNI debe tener 8 dígitos.");
const distinct = (a,b) => requireThat(a !== b, "El origen y el destino deben ser distintos.");
const parts = ["ABCDEFGHJKLMNPQRSTUVWXYZ23456789", 6];

const inserts = {
  ubigeo: ["ubigeo", "codigo_ubigeo departamento provincia distrito", "codigo departamento provincia distrito"],
  terminal: ["sucursal", "nombre direccion telefono codigo_ubigeo", "nombre direccion telefono ubigeo"],
  tipoVehiculo: ["tipo_vehiculo", "nombre descripcion", "nombre descripcion"],
  categoria: ["categoria_licencia", "codigo descripcion", "codigo descripcion"],
  parada: ["parada_ruta", "id_ruta nombre_parada orden tiempo_estimado_min id_sucursal", "ruta nombre orden minutos sucursal"],
  tarifa: ["tarifa", "id_sucursal_origen id_sucursal_destino peso_desde_kg peso_hasta_kg precio vigente_desde vigente_hasta", "origen destino desde hasta precio inicio fin"],
  vehiculo: ["vehiculo", "placa id_tipo_vehiculo marca modelo anio capacidad_carga_kg capacidad_asientos", "placa tipo marca modelo anio carga asientos", "id_vehiculo", "Vehiculo"],
  conductor: ["conductor", "nombres apellidos documento_identidad numero_licencia id_categoria_licencia id_usuario", "nombres apellidos documento licencia categoria usuario", "id_conductor", "Conductor"],
  ruta: ["ruta", "id_sucursal_origen id_sucursal_destino distancia_km tiempo_estimado_min", "origen destino distancia duracion", "id_ruta", "Ruta"],
};

const operations = {
  async clave(db, data, user) {
    requireThat(data.nueva === data.confirmar, "Las contraseñas nuevas no coinciden.");
    const row = await first(db, "SELECT contrasena FROM usuario WHERE id_usuario=$1 FOR UPDATE", [user.id]);
    requireThat(row && await bcrypt.compare(data.anterior,row.contrasena), "La contraseña actual es incorrecta.");
    await db.query("UPDATE usuario SET contrasena=$2 WHERE id_usuario=$1", [user.id,await bcrypt.hash(data.nueva,12)]);
  },
  async rol(db, data, user) {
    requireThat(data.usuario !== user.id, "Otro administrador debe modificar tu acceso.");
    const result = await db.query(`UPDATE usuario SET id_rol=$2,estado=$3 WHERE id_usuario=$1
      AND EXISTS (SELECT FROM rol WHERE id_rol=$2 AND estado='activo')`, [data.usuario,data.rol,data.estado]);
    requireThat(result.rowCount,"El usuario o el rol seleccionado no está disponible.");
  },
  async registrar(db, data, user) {
    distinct(data.origen,data.destino);
    requireThat(data.remitente !== data.destinatario, "Selecciona un remitente y un destinatario distintos.");
    const { total } = await first(db, "SELECT count(*)::int AS total FROM cliente WHERE id_cliente=ANY($1::int[]) AND estado='activo'", [[data.remitente,data.destinatario]]);
    requireThat(total === 2, "Ambos clientes deben estar activos.");
    const paquetes = JSON.stringify(data.paquetes);
    const tariff = await quoteShipment(db,data);
    const codigo = code("ENC");
    const clave = Array.from({ length: parts[1] }, () => parts[0][randomInt(parts[0].length)]).join("");
    const row = await first(db, `INSERT INTO encomienda (codigo_encomienda,clave_entrega,modalidad_pago,monto_total,observaciones,
      id_remitente,id_destinatario,id_tarifa,id_sucursal_origen,id_sucursal_destino,id_usuario)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id_encomienda`,
    [codigo,await bcrypt.hash(clave,12),data.modalidad,tariff.precio,data.observacion,data.remitente,data.destinatario,tariff.id_tarifa,data.origen,data.destino,user.id]);
    await db.query(`INSERT INTO paquete (id_encomienda,descripcion,peso_kg,largo_cm,ancho_cm,alto_cm)
      SELECT $1,descripcion,peso,largo,ancho,alto
      FROM json_to_recordset($2::json) AS p(descripcion text,peso numeric,largo numeric,ancho numeric,alto numeric)`,
      [row.id_encomienda,paquetes]);
    await addEvent(db,row.id_encomienda,"Registrada",data.origen,user.id,data.observacion);
    return { codigo, clave, monto: tariff.precio };
  },
  async pagar(db, data, user) {
    const item = await shipment(db,data.encomienda);
    activeShipment(item);
    requireThat(Number(item.monto_total) > 0, "La encomienda no requiere pago.");
    requireThat(!await first(db,"SELECT 1 FROM pago WHERE id_encomienda=$1 AND estado_pago='pagado'", [data.encomienda]), "La encomienda ya tiene un pago.");
    const numero = code("P");
    await db.query(`INSERT INTO pago (id_encomienda,monto,metodo_pago,tipo_comprobante,numero_comprobante)
      VALUES ($1,$2,$3,$4,$5)`, [data.encomienda,item.monto_total,data.metodo,data.tipo,numero]);
    if (item.estado === "Registrada") await addEvent(db,data.encomienda,"Pagada",item.id_sucursal_origen,user.id);
    return { numero };
  },
  async vender(db, data, user) {
    const trip = await service(db,data.servicio);
    requireThat(trip.estado === "programado" && trip.fecha_hora_salida > new Date(), "La salida ya no admite reservas o ventas.");
    const bus = await first(db,`SELECT v.capacidad_asientos FROM asignacion_recurso a JOIN vehiculo v USING(id_vehiculo)
      WHERE a.id_servicio=$1 AND a.activo AND v.estado='activo'`,[data.servicio]);
    requireThat(bus && data.asiento <= bus.capacidad_asientos, "El asiento está fuera de la capacidad del vehículo asignado.");
    requireThat(await first(db,"SELECT 1 FROM cliente WHERE id_cliente=$1 AND estado='activo'",[data.cliente]),"El cliente no está activo.");
    requireThat(!await first(db,`SELECT 1 FROM pasaje WHERE id_servicio=$1 AND asiento=$2 AND estado IN ('reservado','emitido','embarcado')`,
      [data.servicio,String(data.asiento)]),"El asiento ya está ocupado.",409);
    return await first(db,`INSERT INTO pasaje (id_servicio,id_cliente,id_usuario,id_sucursal_origen,id_sucursal_destino,documento_pasajero,
      nombre_pasajero,asiento,precio,estado,fecha_hora_salida) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id_pasaje AS numero`,
    [data.servicio,data.cliente,user.id,trip.origen,trip.destino,data.documento,data.nombre,String(data.asiento),data.precio,data.estado,trip.fecha_hora_salida]);
  },
  async pasaje(db, data) {
    const ticket = await first(db,"SELECT id_servicio FROM pasaje WHERE id_pasaje=$1",[data.pasaje]);
    requireThat(ticket,"El pasaje no existe.",404);
    const trip = await service(db,ticket.id_servicio);
    requireThat(data.estado === "embarcado" ? ["programado","en curso"].includes(trip.estado) :
      trip.estado === "programado" && trip.fecha_hora_salida > new Date(), "El servicio ya no admite este cambio.");
    const from = { emitido: ["reservado"], anulado: ["reservado","emitido","postergado"], postergado: ["emitido"], embarcado: ["emitido"] };
    const result = await db.query("UPDATE pasaje SET estado=$2 WHERE id_pasaje=$1 AND estado=ANY($3::text[])",[data.pasaje,data.estado,from[data.estado]]);
    requireThat(result.rowCount,"El pasaje no permite ese cambio de estado.");
  },
  async servicio(db, data, user) {
    const result = await first(db,`INSERT INTO servicio_transporte (id_ruta,id_estado_servicio,fecha_hora_salida,fecha_hora_llegada_estimada)
      SELECT r.id_ruta,e.id_estado_servicio,$2::timestamptz,$2::timestamptz+make_interval(mins=>r.tiempo_estimado_min)
      FROM ruta r CROSS JOIN estado_servicio e WHERE r.id_ruta=$1 AND r.estado='activa' AND e.nombre='programado' AND $2::timestamptz>now()
      RETURNING id_servicio AS numero`, [data.ruta,data.salida + "-05:00"]);
    requireThat(result,"Selecciona una ruta activa y una fecha de salida futura.");
    await auditK(db,user.id,"ServicioTransporte",result.numero,"REGISTRO","Servicio programado");
    return result;
  },
  async asignar(db, data, user) {
    const trip = await service(db,data.servicio);
    requireThat(trip.estado === "programado" && trip.fecha_hora_salida > new Date(),"Solo se pueden asignar recursos a un servicio futuro.");
    const bus = await first(db,"SELECT * FROM vehiculo WHERE id_vehiculo=$1 AND estado='activo' FOR UPDATE",[data.vehiculo]);
    const driver = await first(db,"SELECT * FROM conductor WHERE id_conductor=$1 AND estado='activo' FOR UPDATE",[data.conductor]);
    requireThat(bus && driver,"El vehículo y el conductor deben estar activos.");
    const existing = await first(db,"SELECT * FROM asignacion_recurso WHERE id_servicio=$1 AND activo",[data.servicio]);
    if (existing?.id_vehiculo === data.vehiculo && existing.id_conductor === data.conductor) return;
    const used = await first(db,`SELECT 1 FROM asignacion_recurso a JOIN servicio_transporte s USING(id_servicio)
      JOIN estado_servicio e USING(id_estado_servicio) WHERE a.activo AND s.id_servicio<>$1 AND (a.id_vehiculo=$2 OR a.id_conductor=$3)
      AND (e.nombre='en curso' OR (e.nombre='programado' AND s.fecha_hora_salida < $5 AND $4 < s.fecha_hora_llegada_estimada))`,
    [data.servicio,data.vehiculo,data.conductor,trip.fecha_hora_salida,trip.fecha_hora_llegada_estimada]);
    requireThat(!used,"El vehículo o el conductor tiene un cruce de horario.");
    const capacity = await first(db,`SELECT
      (SELECT COALESCE(MAX(CASE WHEN asiento ~ '^[0-9]{1,8}$' THEN asiento::int ELSE 99999 END),0) FROM pasaje
        WHERE id_servicio=$1 AND estado IN ('reservado','emitido','embarcado')) AS asiento,
      (SELECT COALESCE(SUM(e.peso_total_kg),0) FROM servicio_encomienda se JOIN vw_encomienda_resumen e USING(id_encomienda)
        WHERE se.id_servicio=$1 AND activo) AS peso`, [data.servicio]);
    requireThat(capacity.asiento <= bus.capacidad_asientos && Number(capacity.peso) <= Number(bus.capacidad_carga_kg),"El vehículo no tiene capacidad para la carga o los asientos vendidos.");
    if (existing) await db.query("UPDATE asignacion_recurso SET activo=false,fecha_hora_fin=now() WHERE id_asignacion=$1",[existing.id_asignacion]);
    const row = await first(db,`INSERT INTO asignacion_recurso (id_servicio,id_vehiculo,id_conductor,id_usuario)
      VALUES ($1,$2,$3,$4) RETURNING id_asignacion`,[data.servicio,data.vehiculo,data.conductor,user.id]);
    await auditK(db,user.id,"AsignacionRecurso",row.id_asignacion,existing ? "REASIGNACION" : "ASIGNACION","Recursos asignados");
  },
  async carga(db, data, user) {
    const trip = await service(db,data.servicio);
    requireThat(trip.estado === "programado","El servicio ya no admite carga.");
    const item = await shipment(db,data.encomienda);
    requireThat(["Registrada","Pagada"].includes(item.estado),"La encomienda no está lista para despacho.");
    requireThat(item.modalidad_pago === "destinatario" || Number(item.monto_total) === 0 || item.estado === "Pagada","Registra el pago del remitente antes del despacho.");
    requireThat(item.id_sucursal_origen === trip.origen && item.id_sucursal_destino === trip.destino,"La encomienda no corresponde al trayecto.");
    const capacity = await first(db,`SELECT v.capacidad_carga_kg AS capacidad,
      (SELECT COALESCE(SUM(e.peso_total_kg),0) FROM vw_encomienda_resumen e WHERE e.id_encomienda=$2 OR EXISTS
      (SELECT 1 FROM servicio_encomienda se WHERE se.id_servicio=$1 AND se.activo AND se.id_encomienda=e.id_encomienda)) AS peso
      FROM asignacion_recurso a JOIN vehiculo v USING(id_vehiculo) WHERE a.id_servicio=$1 AND a.activo`,[data.servicio,data.encomienda]);
    requireThat(capacity && Number(capacity.peso) <= Number(capacity.capacidad),"Asigna un vehículo con capacidad suficiente.");
    await db.query(`INSERT INTO servicio_encomienda (id_servicio,id_encomienda,id_usuario) VALUES ($1,$2,$3)
      ON CONFLICT (id_servicio,id_encomienda) DO UPDATE SET activo=true,id_usuario=$3,fecha_hora_asignacion=now() WHERE NOT servicio_encomienda.activo`,[data.servicio,data.encomienda,user.id]);
    await auditK(db,user.id,"ServicioEncomienda",data.encomienda,"ASIGNACION","Carga añadida al servicio " + data.servicio);
  },
  async manifiesto(db, data, user) {
    const trip = await service(db,data.servicio);
    requireThat(trip.estado === "programado","El servicio debe estar programado.");
    requireThat(await first(db,"SELECT 1 FROM servicio_encomienda WHERE id_servicio=$1 AND activo",[data.servicio]),"Asigna carga antes de generar un manifiesto.");
    const result = await first(db,`INSERT INTO manifiesto_carga (id_servicio,id_usuario,ruta_archivo) VALUES ($1,$2,$3)
      ON CONFLICT (id_servicio) DO UPDATE SET fecha_hora_generacion=now(),id_usuario=$2 RETURNING id_manifiesto AS numero`,
    [data.servicio,user.id,"/api/manifest/" + data.servicio]);
    await auditK(db,user.id,"ManifiestoCarga",result.numero,"GENERACION_MANIFIESTO","Manifiesto generado");
    return { ...result, archivo: "/api/manifest/" + data.servicio };
  },
  async transicion(db, data, user) {
    const trip = await service(db,data.servicio);
    const from = data.estado === "finalizado" ? "en curso" : "programado";
    requireThat(trip.estado === from,"El servicio no permite este cambio de estado.");
    const assigned = await first(db,`SELECT c.id_usuario FROM asignacion_recurso a JOIN conductor c USING(id_conductor) WHERE id_servicio=$1 AND a.activo`,[data.servicio]);
    if (user.rol === "Conductor") requireThat(data.estado !== "cancelado" && assigned?.id_usuario === user.id,"Solo puedes operar tus servicios asignados.",403);
    if (data.estado === "en curso") requireThat(assigned,"Asigna un vehículo y un conductor antes de iniciar.");
    await db.query(`UPDATE servicio_transporte SET id_estado_servicio=(SELECT id_estado_servicio FROM estado_servicio WHERE nombre=$2),
      fecha_hora_inicio_real=CASE WHEN $2='en curso' THEN now() ELSE fecha_hora_inicio_real END,
      fecha_hora_fin_real=CASE WHEN $2='finalizado' THEN now() ELSE fecha_hora_fin_real END WHERE id_servicio=$1`,[data.servicio,data.estado]);
    const { rows } = await db.query("SELECT id_encomienda FROM servicio_encomienda WHERE id_servicio=$1 AND activo ORDER BY id_encomienda",[data.servicio]);
    if (data.estado === "cancelado") {
      await db.query("UPDATE servicio_encomienda SET activo=false WHERE id_servicio=$1",[data.servicio]);
      await db.query("UPDATE asignacion_recurso SET activo=false,fecha_hora_fin=now() WHERE id_servicio=$1 AND activo",[data.servicio]);
      await db.query("UPDATE pasaje SET estado='anulado' WHERE id_servicio=$1 AND estado IN ('reservado','emitido')",[data.servicio]);
    } else {
      const starting = data.estado === "en curso";
      for (const row of rows) {
        const item = await shipment(db,row.id_encomienda);
        if (!["Entregada","Anulada"].includes(item.estado)) await addEvent(db,row.id_encomienda,starting ? "En tránsito" : "En sucursal de destino",starting ? trip.origen : trip.destino,user.id);
      }
    }
    const action = { "en curso":"INICIO", finalizado:"FIN", cancelado:"CANCELACION" }[data.estado];
    await auditK(db,user.id,"ServicioTransporte",data.servicio,action,"Servicio " + data.estado);
  },
  async evento(db, data, user) {
    const item = await shipment(db,data.encomienda);
    activeShipment(item);
    const state = await first(db,"SELECT nombre FROM estado_encomienda WHERE id_estado=$1",[data.estado]);
    const allowed = {
      "En tránsito": ["Pagada", "Registrada"],
      "En sucursal de destino": ["En tránsito"],
      "En reparto": ["En sucursal de destino", "Reprogramada"],
    };
    requireThat(allowed[state?.nombre]?.includes(item.estado),"La encomienda no permite ese evento desde su estado actual.");
    requireThat(data.sucursal === (state.nombre === "En tránsito" ? item.id_sucursal_origen : item.id_sucursal_destino),"Selecciona el terminal que corresponde al evento.");
    await addEvent(db,data.encomienda,state.nombre,data.sucursal,user.id,data.observacion);
    await auditI(db,user.id,data.encomienda,"REGISTRO_EVENTO",state.nombre);
  },
  async anularEvento(db, data, user) {
    const event = await first(db,"SELECT id_encomienda FROM evento_seguimiento WHERE id_evento=$1",[data.evento]);
    requireThat(event,"El evento no existe.",404);
    activeShipment(await shipment(db,event.id_encomienda));
    const result = await db.query(`UPDATE evento_seguimiento SET anulado=true,motivo_anulacion=$2,fecha_anulacion=clock_timestamp()
      WHERE id_evento=$1 AND NOT anulado
      AND id_evento=(SELECT id_evento FROM evento_seguimiento WHERE id_encomienda=$3 AND NOT anulado ORDER BY fecha_hora DESC,id_evento DESC LIMIT 1)
      AND id_estado IN (SELECT id_estado FROM estado_encomienda WHERE nombre IN ('En tránsito','En sucursal de destino','En reparto'))`,
    [data.evento,data.motivo,event.id_encomienda]);
    requireThat(result.rowCount,"Solo puede anularse el último evento operativo vigente.");
    await auditI(db,user.id,event.id_encomienda,"ANULACION_EVENTO",data.motivo);
  },
  async entregar(db, data, user) {
    digits(data.documento,data.tipo);
    const item = await shipment(db,data.codigo,true);
    await checkDriver(db,user,item);
    deliverable(item);
    requireThat(await bcrypt.compare(data.clave,item.clave_entrega),"La clave de entrega es incorrecta.");
    if (Number(item.monto_total) > 0) requireThat(await first(db,"SELECT 1 FROM pago WHERE id_encomienda=$1 AND estado_pago='pagado'",[item.id_encomienda]),"Registra el pago antes de confirmar la entrega.");
    await db.query(`INSERT INTO entrega (id_encomienda,id_usuario,nombre_receptor,tipo_documento_receptor,numero_documento_receptor)
      VALUES ($1,$2,$3,$4,$5)`,[item.id_encomienda,user.id,data.nombre,data.tipo,data.documento]);
    await addEvent(db,item.id_encomienda,"Entregada",item.id_sucursal_destino,user.id);
    await auditI(db,user.id,item.id_encomienda,"CONFIRMACION_ENTREGA","Entrega validada con clave");
  },
  async fallo(db, data, user) {
    const item = await shipment(db,data.encomienda);
    await checkDriver(db,user,item);
    deliverable(item);
    const result = await db.query(`INSERT INTO entrega_fallida (id_encomienda,id_motivo,id_usuario,numero_intento,observacion)
      SELECT $1,m.id_motivo,$3,(SELECT coalesce(max(numero_intento),0)+1 FROM entrega_fallida WHERE id_encomienda=$1),$4
      FROM motivo_fallo m WHERE m.id_motivo=$2 AND m.estado='activo'`,[data.encomienda,data.motivo,user.id,data.observacion]);
    requireThat(result.rowCount,"El motivo de fallo no está disponible.");
    await addEvent(db,data.encomienda,"Entrega fallida",item.id_sucursal_destino,user.id,data.observacion);
    await auditI(db,user.id,data.encomienda,"ENTREGA_FALLIDA",data.observacion);
  },
  async tratar(db, data, user) {
    if (data.accion === "reprogramar") {
      const today = new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Lima"}).format(new Date());
      requireThat(data.fecha && data.fecha >= today,"Selecciona una fecha de reprogramación válida.");
    }
    const failure = await first(db,"SELECT id_encomienda FROM entrega_fallida WHERE id_entrega_fallida=$1",[data.fallo]);
    requireThat(failure,"La incidencia no existe.",404);
    const item = await shipment(db,failure.id_encomienda);
    requireThat(item.estado === "Entrega fallida","La encomienda no tiene un fallo pendiente.");
    await db.query(`INSERT INTO tratamiento_fallo (id_entrega_fallida,id_usuario,tipo_accion,nueva_fecha_entrega,motivo)
      VALUES ($1,$2,$3,$4,$5)`,[data.fallo,user.id,data.accion,data.accion === "reprogramar" ? data.fecha : null,data.motivo]);
    const reprogram = data.accion === "reprogramar";
    await addEvent(db,item.id_encomienda,reprogram ? "Reprogramada" : "En devolución",item.id_sucursal_destino,user.id,data.motivo);
    await auditI(db,user.id,item.id_encomienda,reprogram ? "REPROGRAMACION" : "DEVOLUCION",data.motivo);
  },
};

async function createClient(db, data, natural) {
  if (natural) digits(data.documento,data.tipo);
  const { id_cliente } = await first(db,`INSERT INTO cliente (tipo_cliente,telefono,correo,direccion)
    VALUES ($1,$2,$3,$4) RETURNING id_cliente`,[natural ? "N" : "J",data.telefono,data.correo,data.direccion]);
  if (natural) await db.query(`INSERT INTO cliente_natural (id_cliente,nombres,apellidos,tipo_documento,numero_documento)
    VALUES ($1,$2,$3,$4,$5)`,[id_cliente,data.nombres,data.apellidos,data.tipo,data.documento]);
  else await db.query("INSERT INTO cliente_juridico (id_cliente,razon_social,ruc,nombre_contacto) VALUES ($1,$2,$3,$4)",
    [id_cliente,data.nombre,data.ruc,data.contacto]);
}

export function apply(action, data, user) {
  return transaction(async db => {
    if (operations[action]) return operations[action](db,data,user);
    if (action === "natural" || action === "empresa") return createClient(db,data,action === "natural");
    const [table, columns, keys, pk, entity] = inserts[action];
    if (action === "ruta" || action === "tarifa") distinct(data.origen,data.destino);
    if (action === "tarifa") {
      requireThat(data.hasta > data.desde,"El peso máximo debe superar al mínimo.");
      requireThat(!data.fin || data.fin >= data.inicio,"Verifica las fechas de vigencia.");
    }
    if (action === "vehiculo") data.placa = data.placa.toUpperCase();
    const values = keys.split(" ").map(key => data[key]);
    const placeholders = values.map((_, index) => "$" + (index + 1)).join(",");
    const query = `INSERT INTO ${table} (${columns.split(" ").join(",")}) VALUES (${placeholders})`;
    if (!pk) return void await db.query(query,values);
    const result = await first(db,query + ` RETURNING ${pk} AS numero`,values);
    await auditK(db,user.id,entity,result.numero,"REGISTRO","Registro creado");
    return result;
  });
}
