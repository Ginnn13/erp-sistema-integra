import { z } from "zod";

export const id = (name, items) => ({
  name,
  items,
  type: "number",
  min: 1,
  max: 2147483647,
});
const text = (name, max = 100, extra = {}) => ({ name, max, ...extra });
const option = (name, choices) => ({ name, choices });
const num = (name, min, max, step = 1) => ({
  name,
  type: "number",
  min,
  max,
  step,
});
const date = (name, type = "date") => ({ name, type });
const optional = (field) => ({ ...field, optional: true });
const doc = () =>
  text("Número de documento", 15, { pattern: "[A-Za-z0-9]{3,15}" });
const dni = () => text("DNI", 8, { pattern: "[0-9]{8}" });
const tipoDoc = () => option("Tipo de documento", ["DNI", "CE", "PASAPORTE"]);
const codigo = () =>
  text("Código de encomienda", 20, { pattern: "[A-Za-z0-9-]{4,20}" });
const clave = () =>
  text("Clave de entrega", 6, { type: "password", pattern: "[A-Za-z0-9]{6}" });
const origen = () => id("Origen", "sucursales");
const destino = () => id("Destino", "sucursales");
const servicio = () => id("Servicio", "programados");
const encomienda = () => id("Encomienda", "envios");
const nota = () => optional(text("Observaciones", 255));
const dinero = (name, min = 0) => num(name, min, 99999999.99, 0.01);
const password = (name, min = 8) => text(name, 72, { type: "password", min });
const distancia = (name) => num(name, 0.01, 999.99, 0.01);
export const packageFields = {
  descripcion: text("Descripción del paquete", 255),
  peso: num("Peso (kg)", 0.01, 999999.99, 0.01),
  largo: distancia("Largo (cm)"),
  ancho: distancia("Ancho (cm)"),
  alto: distancia("Alto (cm)"),
};

export const forms = {
  login: [
    "Iniciar sesión",
    {
      correo: text("Correo", 100, { type: "email" }),
      contrasena: password("Contraseña", 1),
    },
  ],
  rastrear: ["Rastrear encomienda", { codigo: codigo() }],
  clave: [
    "Cambiar contraseña",
    {
      anterior: password("Contraseña actual", 1),
      nueva: password("Contraseña nueva"),
      confirmar: password("Confirmar contraseña"),
    },
  ],
  rol: [
    "Actualizar acceso",
    {
      usuario: id("Usuario", "usuarios"),
      rol: id("Rol", "roles"),
      estado: option("Estado", ["activo", "inactivo"]),
    },
  ],
  ubigeo: [
    "Registrar ubicación",
    {
      codigo: text("Código de ubigeo", 6, { pattern: "[0-9]{6}" }),
      departamento: text("Departamento", 50),
      provincia: text("Provincia", 50),
      distrito: text("Distrito", 50),
    },
  ],
  terminal: [
    "Registrar terminal",
    {
      nombre: text("Nombre", 80),
      direccion: text("Dirección", 150),
      telefono: optional(
        text("Teléfono", 15, { type: "tel", pattern: "[+0-9 ()-]{7,15}" }),
      ),
      ubigeo: { ...text("Ubigeo", 6), items: "ubicaciones" },
    },
  ],
  tarifa: [
    "Registrar tarifa",
    {
      origen: origen(),
      destino: destino(),
      desde: num("Peso desde (kg)", 0, 999999.99, 0.01),
      hasta: num("Peso hasta (kg)", 0.01, 999999.99, 0.01),
      precio: dinero("Precio (S/)"),
      inicio: date("Vigente desde"),
      fin: optional(date("Vigente hasta")),
    },
  ],
  natural: [
    "Registrar persona",
    {
      nombres: text("Nombres"),
      apellidos: text("Apellidos"),
      tipo: tipoDoc(),
      documento: doc(),
      telefono: text("Teléfono", 15, {
        type: "tel",
        pattern: "[+0-9 ()-]{7,15}",
      }),
      correo: optional(text("Correo", 100, { type: "email" })),
      direccion: optional(text("Dirección", 150)),
    },
  ],
  empresa: [
    "Registrar empresa",
    {
      nombre: text("Razón social", 150),
      ruc: text("RUC", 11, { pattern: "[0-9]{11}" }),
      contacto: optional(text("Contacto")),
      telefono: text("Teléfono", 15, {
        type: "tel",
        pattern: "[+0-9 ()-]{7,15}",
      }),
      correo: optional(text("Correo", 100, { type: "email" })),
      direccion: optional(text("Dirección", 150)),
    },
  ],
  registrar: [
    "Registrar encomienda",
    {
      remitente: id("Remitente", "personas"),
      destinatario: id("Destinatario", "personas"),
      origen: origen(),
      destino: destino(),
      modalidad: option("Paga", ["remitente", "destinatario"]),
      observacion: nota(),
      ...packageFields,
    },
  ],
  pagar: [
    "Registrar pago",
    {
      encomienda: encomienda(),
      metodo: option("Método", [
        "efectivo",
        "tarjeta",
        "transferencia",
        "billetera_digital",
      ]),
      tipo: option("Comprobante", ["boleta", "factura", "ticket"]),
    },
  ],
  vender: [
    "Emitir o reservar pasaje",
    {
      servicio: id("Servicio", "programados"),
      cliente: id("Cliente", "personas"),
      nombre: text("Nombre del pasajero", 150),
      documento: doc(),
      asiento: num("Asiento", 1, 9999),
      precio: dinero("Precio (S/)"),
      estado: option("Operación", ["emitido", "reservado"]),
    },
  ],
  pasaje: [
    "Actualizar pasaje",
    {
      pasaje: id("Pasaje", "tickets"),
      estado: option("Nuevo estado", [
        "emitido",
        "anulado",
        "postergado",
        "embarcado",
      ]),
    },
  ],
  tipoVehiculo: [
    "Crear tipo de vehículo",
    {
      nombre: text("Nombre", 50),
      descripcion: optional(text("Descripción", 150)),
    },
  ],
  categoria: [
    "Crear categoría de licencia",
    { codigo: text("Código", 15), descripcion: text("Descripción", 150) },
  ],
  vehiculo: [
    "Registrar vehículo",
    {
      placa: text("Placa", 15, { pattern: "[A-Za-z0-9-]{5,15}" }),
      tipo: id("Tipo", "tipos"),
      marca: text("Marca", 50),
      modelo: text("Modelo", 50),
      anio: num("Año", 1990, 2100),
      carga: num("Capacidad de carga (kg)", 0.01, 99999999.99, 0.01),
      asientos: num("Asientos", 0, 9999),
    },
  ],
  conductor: [
    "Registrar conductor",
    {
      nombres: text("Nombres"),
      apellidos: text("Apellidos"),
      documento: doc(),
      licencia: text("Licencia", 25),
      categoria: id("Categoría", "categorias"),
      usuario: optional(id("Cuenta del conductor", "cuentasConductor")),
    },
  ],
  ruta: [
    "Registrar ruta",
    {
      origen: origen(),
      destino: destino(),
      distancia: num("Distancia (km)", 0.01, 99999999.99, 0.01),
      duracion: num("Duración (min)", 1, 100000),
    },
  ],
  parada: [
    "Añadir parada",
    {
      ruta: id("Ruta", "trayectos"),
      nombre: text("Nombre", 100),
      orden: num("Orden", 1, 10000),
      minutos: optional(num("Tiempo estimado (min)", 0, 100000)),
      sucursal: optional(id("Terminal", "sucursales")),
    },
  ],
  servicio: [
    "Programar servicio",
    {
      ruta: id("Ruta", "trayectos"),
      salida: date("Salida (hora de Lima)", "datetime-local"),
    },
  ],
  asignar: [
    "Asignar vehículo y conductor",
    {
      servicio: servicio(),
      vehiculo: id("Vehículo", "unidades"),
      conductor: id("Conductor", "choferes"),
    },
  ],
  carga: [
    "Asignar encomienda al servicio",
    { servicio: servicio(), encomienda: encomienda() },
  ],
  manifiesto: ["Generar manifiesto de carga", { servicio: servicio() }],
  transicion: [
    "Actualizar servicio",
    {
      servicio: id("Servicio", "operables"),
      estado: option("Acción", [
        ["en curso", "Iniciar"],
        ["finalizado", "Finalizar"],
        ["cancelado", "Cancelar"],
      ]),
    },
  ],
  evento: [
    "Registrar evento",
    {
      encomienda: encomienda(),
      estado: id("Estado", "estados"),
      sucursal: id("Terminal", "sucursales"),
      observacion: nota(),
    },
  ],
  anularEvento: [
    "Anular evento",
    { evento: id("Evento", "eventosActivos"), motivo: text("Motivo", 255) },
  ],
  entregar: [
    "Confirmar entrega",
    {
      codigo: codigo(),
      clave: clave(),
      nombre: text("Nombre de quien recibe", 150),
      tipo: tipoDoc(),
      documento: doc(),
    },
  ],
  fallo: [
    "Registrar intento fallido",
    {
      encomienda: encomienda(),
      motivo: id("Motivo", "motivos"),
      observacion: nota(),
    },
  ],
  tratar: [
    "Resolver incidencia",
    {
      fallo: id("Incidencia", "fallosPendientes"),
      accion: option("Acción", ["reprogramar", "devolver"]),
      fecha: optional(date("Nueva fecha")),
      motivo: text("Motivo", 255),
    },
  ],
};

export const screens = {
  cuenta: [
    "Tu perfil y la administración de accesos.",
    ["cuentas"],
    ["clave", "rol"],
  ],
  terminales: [
    "Terminales de atención, ubigeos y precios por tramo.",
    ["terminales", "tarifas"],
    ["terminal", "ubigeo", "tarifa"],
  ],
  clientes: [
    "Personas y empresas registradas en el directorio.",
    ["clientes"],
    ["natural", "empresa"],
  ],
  encomiendas: [
    "Registra paquetes y consulta su estado operativo.",
    ["encomiendas"],
    ["registrar"],
  ],
  documentos: [
    "Consulta las guías y registra comprobantes de pago interno.",
    ["guias", "pagos"],
    ["pagar"],
  ],
  viajes: [
    "Revisa las próximas salidas y su disponibilidad de asientos.",
    ["viajes", "ocupacion"],
    [],
  ],
  pasajes: [
    "Emite o reserva un asiento en un viaje programado.",
    ["viajes", "ocupacion", "pasajes"],
    ["vender"],
  ],
  embarque: [
    "Consulta el manifiesto de pasajeros y actualiza el estado del pasaje.",
    ["pasajes"],
    ["pasaje"],
  ],
  asignaciones: [
    "Coordina recursos, carga y el manifiesto de cada servicio.",
    ["asignaciones", "carga", "manifiestos"],
    ["asignar", "carga", "manifiesto"],
  ],
  flota: [
    "Registra vehículos, conductores y sus catálogos.",
    ["vehiculos", "conductores"],
    ["vehiculo", "conductor", "tipoVehiculo", "categoria"],
  ],
  rutas: [
    "Configura trayectos y sus paradas intermedias.",
    ["rutas", "paradas"],
    ["ruta", "parada"],
  ],
  servicios: [
    "Programa viajes y actualiza su ejecución.",
    ["servicios", "bitacora"],
    ["servicio", "transicion"],
  ],
  entregas: [
    "Confirma la entrega al destinatario con la clave de su encomienda.",
    [],
    ["entregar"],
  ],
  analitica: [
    "Consulta los indicadores y descarga el resumen en CSV.",
    ["indicadores", "actividad"],
    [],
  ],
  eventos: [
    "Registra avances y conserva el historial de anulaciones.",
    ["eventos"],
    ["evento", "anularEvento"],
  ],
  incidencias: [
    "Registra el intento fallido y decide si reprogramar o devolver.",
    ["incidencias"],
    ["fallo", "tratar"],
  ],
};

const admin = [
  "rol",
  "ubigeo",
  "terminal",
  "tarifa",
  "tipoVehiculo",
  "categoria",
  "vehiculo",
  "conductor",
  "ruta",
  "parada",
  "servicio",
  "asignar",
  "carga",
  "manifiesto",
  "anularEvento",
  "tratar",
];
const conductor = ["clave", "rastrear", "transicion", "entregar", "fallo"];

export function canRun(action, user) {
  if (["rastrear", "login"].includes(action)) return true;
  if (!user || !Object.hasOwn(forms, action)) return false;
  if (user.rol === "Administrador") return true;
  if (user.rol === "Conductor") return conductor.includes(action);
  return (
    user.rol === "Vendedor" &&
    !admin.includes(action) &&
    action !== "transicion"
  );
}

export function canView(screen, user) {
  if (!user) return false;
  if (screen === "inicio") return true;
  if (!Object.hasOwn(screens, screen)) return false;
  if (user.rol === "Administrador") return true;
  if (user.rol === "Conductor")
    return ["cuenta", "servicios", "incidencias", "entregas"].includes(screen);
  return (
    user.rol === "Vendedor" &&
    [
      "cuenta",
      "terminales",
      "clientes",
      "encomiendas",
      "documentos",
      "viajes",
      "pasajes",
      "embarque",
      "eventos",
      "incidencias",
      "entregas",
    ].includes(screen)
  );
}

function fieldSchema(fields) {
  const shape = Object.fromEntries(
    Object.entries(fields).map(([key, field]) => {
      let schema = z.string().max(field.max ?? 100);
      if (field.type !== "password") schema = schema.trim();
      if (field.type === "number") {
        schema = z
          .string()
          .regex(field.step && field.step < 1 ? /^\d+(?:\.\d{1,2})?$/ : /^\d+$/)
          .transform(Number)
          .pipe(z.number().min(field.min).max(field.max));
      } else if (field.type === "date") schema = z.iso.date();
      else if (field.type === "datetime-local")
        schema = z.iso
          .datetime({ local: true })
          .refine((value) => !value.endsWith("Z"));
      else {
        schema = schema.min(field.min ?? 1);
        if (field.pattern)
          schema = schema.regex(new RegExp("^" + field.pattern + "$"));
        if (field.type === "email") schema = schema.pipe(z.email());
        if (field.choices)
          schema = schema.refine((value) =>
            field.choices.some(
              (choice) =>
                value === (Array.isArray(choice) ? choice[0] : choice),
            ),
          );
        if (field.type === "password")
          schema = schema.refine(
            (value) => new TextEncoder().encode(value).length <= 72,
          );
      }
      return [
        key,
        field.optional
          ? z.preprocess(
              (value) =>
                value === "" || value === undefined ? undefined : value,
              schema.optional(),
            )
          : schema,
      ];
    }),
  );
  return z.object(shape);
}

const editStates = {
  terminal: ["activa", "inactiva"],
  tarifa: ["activa", "inactiva"],
  ruta: ["activa", "inactiva"],
  vehiculo: ["activo", "inactivo"],
  conductor: ["activo", "inactivo"],
  natural: ["activo", "inactivo"],
  empresa: ["activo", "inactivo"],
};

export function editableForm(action) {
  const [, fields] = forms[action];
  return [
    "Guardar cambios",
    editStates[action]
      ? { ...fields, estado: option("Estado", editStates[action]) }
      : fields,
  ];
}

const packageSizes = Object.fromEntries(
  Object.entries(packageFields).filter(([key]) => key !== "descripcion"),
);
const quoteSchema = fieldSchema({
  origen: origen(),
  destino: destino(),
  ...packageSizes,
}).extend({
  adicionales: z.array(fieldSchema(packageSizes)).max(19).optional(),
});

export function parseQuote(values) {
  return quoteSchema
    .transform((data) => ({
      origen: data.origen,
      destino: data.destino,
      paquetes: [
        Object.fromEntries(
          Object.keys(packageSizes).map((key) => [key, data[key]]),
        ),
        ...(data.adicionales ?? []),
      ],
    }))
    .safeParse(values);
}

export function parseForm(action, values, edit = false) {
  const schema = fieldSchema(edit ? editableForm(action)[1] : forms[action][1]);
  if (action !== "registrar") return schema.safeParse(values);
  return schema
    .extend({
      adicionales: z.array(fieldSchema(packageFields)).max(19).optional(),
    })
    .transform((data) => ({
      ...data,
      paquetes: [
        Object.fromEntries(
          Object.keys(packageFields).map((key) => [key, data[key]]),
        ),
        ...(data.adicionales ?? []),
      ],
    }))
    .safeParse(values);
}
