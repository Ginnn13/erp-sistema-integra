import { AppError, pool, transaction } from "./db.mjs";
import { canRun, parseForm } from "./forms.mjs";

const records = {
  terminal: ["sucursal", "id_sucursal", { nombre:"nombre", direccion:"direccion", telefono:"telefono", ubigeo:"codigo_ubigeo", estado:"estado" }],
  tarifa: ["tarifa", "id_tarifa", { origen:"id_sucursal_origen", destino:"id_sucursal_destino", desde:"peso_desde_kg", hasta:"peso_hasta_kg", precio:"precio", inicio:"vigente_desde", fin:"vigente_hasta", estado:"estado" }],
  vehiculo: ["vehiculo", "id_vehiculo", { placa:"placa", tipo:"id_tipo_vehiculo", marca:"marca", modelo:"modelo", anio:"anio", carga:"capacidad_carga_kg", asientos:"capacidad_asientos", estado:"estado" }, "Vehiculo"],
  conductor: ["conductor", "id_conductor", { nombres:"nombres", apellidos:"apellidos", documento:"documento_identidad", licencia:"numero_licencia", categoria:"id_categoria_licencia", usuario:"id_usuario", estado:"estado" }, "Conductor"],
  ruta: ["ruta", "id_ruta", { origen:"id_sucursal_origen", destino:"id_sucursal_destino", distancia:"distancia_km", duracion:"tiempo_estimado_min", estado:"estado" }, "Ruta"],
  parada: ["parada_ruta", "id_parada", { ruta:"id_ruta", nombre:"nombre_parada", orden:"orden", minutos:"tiempo_estimado_min", sucursal:"id_sucursal" }],
};
const clientFields = {
  natural: ["cliente_natural", { nombres:"nombres", apellidos:"apellidos", tipo:"tipo_documento", documento:"numero_documento" }],
  empresa: ["cliente_juridico", { nombre:"razon_social", ruc:"ruc", contacto:"nombre_contacto" }],
};
const contact = { telefono:"telefono", correo:"correo", direccion:"direccion", estado:"estado" };
const get = async (db, sql, args) => (await db.query(sql,args)).rows[0];
const select = (fields, alias) => Object.entries(fields).map(([key,col]) => `${alias}.${col}::text AS "${key}"`).join(", ");
const assigned = `FROM asignacion_recurso a JOIN servicio_transporte s USING(id_servicio)
  JOIN estado_servicio es USING(id_estado_servicio) WHERE a.activo AND es.nombre IN ('programado','en curso')`;

function authorize(action, id, user) {
  if (!Object.hasOwn(records,action) && !Object.hasOwn(clientFields,action)) throw new AppError("Catálogo desconocido.",404);
  if (!canRun(action,user)) throw new AppError("No tienes permiso para editar este registro.",user ? 403 : 401);
  if (!/^[1-9]\d{0,9}$/.test(String(id)) || Number(id)>2147483647) throw new AppError("Identificador inválido.");
}

async function read(db, action, id, lock = false) {
  let row;
  if (Object.hasOwn(clientFields,action)) {
    const [table, fields] = clientFields[action];
    row = await get(db,`SELECT ${select(contact,"c")}, ${select(fields,"n")}
      FROM cliente c JOIN ${table} n USING(id_cliente) WHERE c.id_cliente=$1 ${lock ? "FOR UPDATE OF c,n" : ""}`,[id]);
  } else {
    const [table, pk, fields] = records[action];
    row = await get(db,`SELECT ${select(fields,"r")} FROM ${table} r WHERE r.${pk}=$1 ${lock ? "FOR UPDATE OF r" : ""}`,[id]);
  }
  if (!row) throw new AppError("El registro ya no está disponible.",404);
  return row;
}

export function readCatalog(action,id,user) {
  authorize(action,id,user);
  return read(pool(),action,id);
}

function update(db, table, pk, id, fields, data) {
  const entries = Object.entries(fields);
  return db.query(`UPDATE ${table} SET ${entries.map(([,col],index)=>col+"=$"+(index+2)).join(", ")} WHERE ${pk}=$1`,
    [id,...entries.map(([key])=>data[key] ?? null)]);
}

async function validateChanges(db, action, id, data, old) {
  if (["ruta","tarifa"].includes(action) && data.origen === data.destino) throw new AppError("El origen y el destino deben ser distintos.");
  if (action === "tarifa" && (data.hasta <= data.desde || (data.fin && data.fin < data.inicio))) {
    throw new AppError("Revisa el rango de pesos y las fechas de vigencia.");
  }
  if (action === "natural" && data.tipo === "DNI" && !/^\d{8}$/.test(data.documento)) throw new AppError("El DNI debe tener 8 dígitos.");
  if (action === "conductor" && data.usuario !== undefined && data.usuario !== Number(old.usuario)) {
    const user = await get(db,`SELECT 1 FROM usuario u JOIN rol r USING(id_rol)
      WHERE u.id_usuario=$1 AND u.estado='activo' AND r.estado='activo' AND r.nombre='Conductor'`,[data.usuario]);
    if (!user) throw new AppError("Selecciona una cuenta activa de conductor.");
  }
  if (action === "vehiculo" || action === "conductor") {
    const foreign = action === "vehiculo" ? "id_vehiculo" : "id_conductor";
    const changesCapacity = action === "vehiculo" && (data.carga < Number(old.carga) || data.asientos < Number(old.asientos));
    const changesUser = action === "conductor" && String(data.usuario ?? "") !== (old.usuario ?? "");
    if ((data.estado === "inactivo" || changesCapacity || changesUser) && await get(db,`SELECT 1 ${assigned} AND a.${foreign}=$1 LIMIT 1`,[id])) {
      throw new AppError("El recurso está asignado a un servicio vigente. Reasígnalo antes de cambiar su disponibilidad, capacidad o cuenta.",409);
    }
  }
  if (action === "terminal" && old.estado === "activa" && data.estado === "inactiva") {
    if (await get(db,`SELECT 1 FROM ruta WHERE estado='activa'
      AND (id_sucursal_origen=$1 OR id_sucursal_destino=$1) LIMIT 1`,[id])) {
      throw new AppError("El terminal tiene rutas activas asociadas. Inactiva esas rutas antes de cerrar el terminal.",409);
    }
  }
  if (action === "ruta") {
    const changesEndpoints = data.origen !== Number(old.origen) || data.destino !== Number(old.destino);
    if (changesEndpoints && await get(db,"SELECT 1 FROM servicio_transporte WHERE id_ruta=$1 LIMIT 1",[id])) {
      throw new AppError("El tramo ya tiene historial de servicios. Registra una ruta nueva para otro origen o destino.",409);
    }
    if (data.estado === "inactiva" && await get(db,`SELECT 1 FROM servicio_transporte s JOIN estado_servicio es USING(id_estado_servicio)
      WHERE s.id_ruta=$1 AND es.nombre IN ('programado','en curso') LIMIT 1`,[id])) {
      throw new AppError("La ruta tiene servicios vigentes. Ciérralos o cancélalos antes de inactivarla.",409);
    }
  }
}

export function saveCatalog(action,id,values,user) {
  authorize(action,id,user);
  const parsed = parseForm(action,values,true);
  if (!parsed.success) throw new AppError("Revisa los campos de la ficha antes de guardar.");
  const data = parsed.data;
  return transaction(async db => {
    const old = await read(db,action,id,true);
    await validateChanges(db,action,id,data,old);
    if (Object.hasOwn(clientFields,action)) {
      const [table, fields] = clientFields[action];
      await update(db,"cliente","id_cliente",id,contact,data);
      await update(db,table,"id_cliente",id,fields,data);
      return;
    }
    const [table, pk, fields, entity] = records[action];
    if (action === "vehiculo") data.placa = data.placa.toUpperCase();
    await update(db,table,pk,id,fields,data);
    if (entity) {
      const operation = old.estado === data.estado ? "ACTUALIZACION" : data.estado.startsWith("in") ? "INACTIVACION" : "ACTIVACION";
      await db.query(`INSERT INTO bitacora_transporte(id_usuario,tipo_entidad,id_registro,tipo_operacion,detalle)
        VALUES($1,$2,$3,$4,$5)`,[user.id,entity,id,operation,"Ficha actualizada desde el catálogo"]);
    }
  });
}
