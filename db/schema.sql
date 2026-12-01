BEGIN;

-- 1.1. Entidad Rol (Incorporada para integridad referencial de Usuario)
CREATE TABLE rol (
    id_rol INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(30) NOT NULL UNIQUE,
    descripcion VARCHAR(150),
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo'))
);

-- 1.2. Entidad Usuario (Transversal administrada por Módulo J)
-- Nota: Se usa 'contrasena' sin 'ñ' en cumplimiento de ISO/IEC 9075
CREATE TABLE usuario (
    id_usuario INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_rol INTEGER NOT NULL REFERENCES rol(id_rol) ON UPDATE CASCADE ON DELETE RESTRICT,
    correo VARCHAR(100) NOT NULL UNIQUE,
    contrasena VARCHAR(255) NOT NULL, -- Almacena Hash criptográfico (BCrypt/Argon2)
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
    apellido VARCHAR(100) NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    dni CHAR(8) NOT NULL UNIQUE CHECK (dni ~ '^[0-9]{8}$')
);

-- 1.3. Entidad Ubigeo (Catálogo oficial INEI)
CREATE TABLE ubigeo (
    codigo_ubigeo CHAR(6) PRIMARY KEY CHECK (codigo_ubigeo ~ '^[0-9]{6}$'),
    departamento VARCHAR(50) NOT NULL,
    provincia VARCHAR(50) NOT NULL,
    distrito VARCHAR(50) NOT NULL
);

-- 1.4. Entidad Sucursal (Terminales operativos)
CREATE TABLE sucursal (
    id_sucursal INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE,
    direccion VARCHAR(150) NOT NULL,
    telefono VARCHAR(15),
    estado VARCHAR(10) NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'inactiva')),
    codigo_ubigeo CHAR(6) NOT NULL REFERENCES ubigeo(codigo_ubigeo) ON UPDATE CASCADE ON DELETE RESTRICT
);

-- 1.5. Supertipo Cliente (Jerarquía Total y Exclusiva: Natural 'N' / Jurídico 'J')
CREATE TABLE cliente (
    id_cliente INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo_cliente CHAR(1) NOT NULL CHECK (tipo_cliente IN ('N', 'J')),
    telefono VARCHAR(15) NOT NULL,
    correo VARCHAR(100),
    direccion VARCHAR(150),
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 1.6. Subtipo ClienteNatural
CREATE TABLE cliente_natural (
    id_cliente INTEGER PRIMARY KEY REFERENCES cliente(id_cliente) ON UPDATE CASCADE ON DELETE CASCADE,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    tipo_documento VARCHAR(10) NOT NULL CHECK (tipo_documento IN ('DNI', 'CE', 'PASAPORTE')),
    numero_documento VARCHAR(15) NOT NULL,
    CONSTRAINT uq_cliente_natural_documento UNIQUE (tipo_documento, numero_documento)
);

-- 1.7. Subtipo ClienteJuridico
CREATE TABLE cliente_juridico (
    id_cliente INTEGER PRIMARY KEY REFERENCES cliente(id_cliente) ON UPDATE CASCADE ON DELETE CASCADE,
    razon_social VARCHAR(150) NOT NULL,
    ruc CHAR(11) NOT NULL UNIQUE CHECK (ruc ~ '^[0-9]{11}$'),
    nombre_contacto VARCHAR(100)
);

-- 1.8. Entidad Tarifa (Matriz tarifaria por sucursales y rango de peso)
CREATE TABLE tarifa (
    id_tarifa INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_sucursal_origen INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_sucursal_destino INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    peso_desde_kg NUMERIC(8,2) NOT NULL CHECK (peso_desde_kg >= 0),
    peso_hasta_kg NUMERIC(8,2) NOT NULL CHECK (peso_hasta_kg > peso_desde_kg),
    precio NUMERIC(10,2) NOT NULL CHECK (precio >= 0),
    vigente_desde DATE NOT NULL,
    vigente_hasta DATE,
    estado VARCHAR(10) NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'inactiva')),
    CONSTRAINT chk_tarifa_sucursales_distintas CHECK (id_sucursal_origen <> id_sucursal_destino),
    CONSTRAINT chk_tarifa_vigencia CHECK (vigente_hasta IS NULL OR vigente_hasta >= vigente_desde),
    CONSTRAINT uq_tarifa_tramo_peso UNIQUE (id_sucursal_origen, id_sucursal_destino, peso_desde_kg, vigente_desde)
);

-- 1.9. Entidad EstadoEncomienda (Catálogo unificado entre Módulo J y Módulo I)
CREATE TABLE estado_encomienda (
    id_estado INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(30) NOT NULL UNIQUE,
    descripcion VARCHAR(100)
);

-- 1.10. Entidad Encomienda
CREATE TABLE encomienda (
    id_encomienda INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo_encomienda VARCHAR(20) NOT NULL UNIQUE,
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    clave_entrega VARCHAR(255) NOT NULL, -- Hash criptográfico de la clave de 6 caracteres (RNF-22 / RNF-06)
    modalidad_pago VARCHAR(12) NOT NULL CHECK (modalidad_pago IN ('remitente', 'destinatario')),
    monto_total NUMERIC(10,2) NOT NULL CHECK (monto_total >= 0),
    observaciones VARCHAR(255),
    id_remitente INTEGER NOT NULL REFERENCES cliente(id_cliente) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_destinatario INTEGER NOT NULL REFERENCES cliente(id_cliente) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_tarifa INTEGER NOT NULL REFERENCES tarifa(id_tarifa) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_sucursal_origen INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_sucursal_destino INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_encomienda_sucursales_distintas CHECK (id_sucursal_origen <> id_sucursal_destino)
);

-- 1.11. Entidad Paquete (Incluye columna calculada para peso_volumetrico_kg)
CREATE TABLE paquete (
    id_paquete INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encomienda INTEGER NOT NULL REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE CASCADE,
    descripcion VARCHAR(255) NOT NULL,
    peso_kg NUMERIC(8,2) NOT NULL CHECK (peso_kg > 0),
    largo_cm NUMERIC(6,2) NOT NULL CHECK (largo_cm > 0),
    ancho_cm NUMERIC(6,2) NOT NULL CHECK (ancho_cm > 0),
    alto_cm NUMERIC(6,2) NOT NULL CHECK (alto_cm > 0),
    peso_volumetrico_kg NUMERIC(8,2) GENERATED ALWAYS AS (ROUND((largo_cm * ancho_cm * alto_cm) / 5000.0, 2)) STORED
);

-- 1.12. Entidad Pago
CREATE TABLE pago (
    id_pago INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encomienda INTEGER NOT NULL REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE RESTRICT,
    monto NUMERIC(10,2) NOT NULL CHECK (monto > 0),
    metodo_pago VARCHAR(20) NOT NULL CHECK (metodo_pago IN ('efectivo', 'tarjeta', 'transferencia', 'billetera_digital')),
    fecha_pago TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    estado_pago VARCHAR(10) NOT NULL DEFAULT 'pagado' CHECK (estado_pago IN ('pendiente', 'pagado', 'rechazado', 'anulado')),
    tipo_comprobante VARCHAR(10) CHECK (tipo_comprobante IN ('boleta', 'factura', 'ticket')),
    numero_comprobante VARCHAR(20),
    CONSTRAINT uq_pago_comprobante UNIQUE (tipo_comprobante, numero_comprobante)
);


-- ============================================================================
-- BLOQUE 2: MÓDULO K — GESTIÓN DE TRANSPORTE, FLOTA, CONDUCTORES Y RUTAS
-- (Se crea antes de 'Pasaje' porque Pasaje referencia a ServicioTransporte)
-- ============================================================================

-- 2.1. Entidad TipoVehiculo
CREATE TABLE tipo_vehiculo (
    id_tipo_vehiculo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(50) NOT NULL UNIQUE,
    descripcion VARCHAR(150),
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo'))
);

-- 2.2. Entidad Vehiculo
CREATE TABLE vehiculo (
    id_vehiculo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    placa VARCHAR(15) NOT NULL UNIQUE,
    id_tipo_vehiculo INTEGER NOT NULL REFERENCES tipo_vehiculo(id_tipo_vehiculo) ON UPDATE CASCADE ON DELETE RESTRICT,
    marca VARCHAR(50) NOT NULL,
    modelo VARCHAR(50) NOT NULL,
    anio INTEGER NOT NULL CHECK (anio >= 1990 AND anio <= 2100),
    capacidad_carga_kg NUMERIC(10,2) NOT NULL CHECK (capacidad_carga_kg > 0),
    capacidad_asientos INTEGER NOT NULL DEFAULT 40 CHECK (capacidad_asientos >= 0),
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2.3. Entidad CategoriaLicencia
CREATE TABLE categoria_licencia (
    id_categoria_licencia INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(15) NOT NULL UNIQUE,
    descripcion VARCHAR(150) NOT NULL,
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo'))
);

-- 2.4. Entidad Conductor (Incluye relación 1:1 opcional con Usuario y fecha_registro)
CREATE TABLE conductor (
    id_conductor INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    documento_identidad VARCHAR(15) NOT NULL UNIQUE,
    numero_licencia VARCHAR(25) NOT NULL UNIQUE,
    id_categoria_licencia INTEGER NOT NULL REFERENCES categoria_licencia(id_categoria_licencia) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER UNIQUE REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE SET NULL,
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo')),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2.5. Entidad Ruta
CREATE TABLE ruta (
    id_ruta INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_sucursal_origen INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_sucursal_destino INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    distancia_km NUMERIC(10,2) NOT NULL CHECK (distancia_km > 0),
    tiempo_estimado_min INTEGER NOT NULL CHECK (tiempo_estimado_min > 0),
    estado VARCHAR(10) NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'inactiva')),
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_ruta_sucursales_distintas CHECK (id_sucursal_origen <> id_sucursal_destino)
);

-- 2.6. Entidad ParadaRuta (Vinculada opcionalmente con Sucursal para trazabilidad de checkpoints)
CREATE TABLE parada_ruta (
    id_parada INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_ruta INTEGER NOT NULL REFERENCES ruta(id_ruta) ON UPDATE CASCADE ON DELETE CASCADE,
    id_sucursal INTEGER REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    nombre_parada VARCHAR(100) NOT NULL,
    orden INTEGER NOT NULL CHECK (orden > 0),
    tiempo_estimado_min INTEGER CHECK (tiempo_estimado_min >= 0),
    CONSTRAINT uq_parada_ruta_orden UNIQUE (id_ruta, orden)
);

-- 2.7. Entidad EstadoServicio
CREATE TABLE estado_servicio (
    id_estado_servicio INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(20) NOT NULL UNIQUE CHECK (nombre IN ('programado', 'en curso', 'finalizado', 'cancelado')),
    descripcion VARCHAR(150)
);

-- 2.8. Entidad ServicioTransporte (Programación de viajes / salidas)
CREATE TABLE servicio_transporte (
    id_servicio INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_ruta INTEGER NOT NULL REFERENCES ruta(id_ruta) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_estado_servicio INTEGER NOT NULL REFERENCES estado_servicio(id_estado_servicio) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_hora_salida TIMESTAMPTZ NOT NULL,
    fecha_hora_llegada_estimada TIMESTAMPTZ NOT NULL,
    fecha_hora_inicio_real TIMESTAMPTZ,
    fecha_hora_fin_real TIMESTAMPTZ,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_servicio_fechas_programadas CHECK (fecha_hora_llegada_estimada > fecha_hora_salida),
    CONSTRAINT chk_servicio_fechas_reales CHECK (fecha_hora_fin_real IS NULL OR (fecha_hora_inicio_real IS NOT NULL AND fecha_hora_fin_real >= fecha_hora_inicio_real))
);

-- 2.9. Entidad AsignacionRecurso (Historial y asignación activa de Vehículo y Conductor)
CREATE TABLE asignacion_recurso (
    id_asignacion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_servicio INTEGER NOT NULL REFERENCES servicio_transporte(id_servicio) ON UPDATE CASCADE ON DELETE CASCADE,
    id_vehiculo INTEGER NOT NULL REFERENCES vehiculo(id_vehiculo) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_conductor INTEGER NOT NULL REFERENCES conductor(id_conductor) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_hora_asignacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_hora_fin TIMESTAMPTZ,
    motivo_cambio VARCHAR(255),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_asignacion_fechas CHECK (fecha_hora_fin IS NULL OR fecha_hora_fin >= fecha_hora_asignacion)
);

-- Índice único parcial: Garantiza que un servicio tenga solo una asignación de recursos activa a la vez
CREATE UNIQUE INDEX uq_asignacion_recurso_servicio_activo
ON asignacion_recurso (id_servicio)
WHERE (activo = TRUE);

-- 2.10. Entidad ServicioEncomienda (Asociación de carga transportada por servicio)
CREATE TABLE servicio_encomienda (
    id_servicio INTEGER NOT NULL REFERENCES servicio_transporte(id_servicio) ON UPDATE CASCADE ON DELETE CASCADE,
    id_encomienda INTEGER NOT NULL REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_hora_asignacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (id_servicio, id_encomienda)
);

-- Índice único parcial: Garantiza la regla de negocio R13 (una encomienda solo tiene una asignación activa a la vez)
CREATE UNIQUE INDEX uq_servicio_encomienda_activa
ON servicio_encomienda (id_encomienda)
WHERE (activo = TRUE);

-- 2.11. Entidad ManifiestoCarga
CREATE TABLE manifiesto_carga (
    id_manifiesto INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_servicio INTEGER NOT NULL UNIQUE REFERENCES servicio_transporte(id_servicio) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_hora_generacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ruta_archivo VARCHAR(255) NOT NULL
);

-- 2.12. Entidad BitacoraTransporte (Auditoría del Módulo K)
CREATE TABLE bitacora_transporte (
    id_bitacora BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    tipo_entidad VARCHAR(30) NOT NULL CHECK (tipo_entidad IN (
        'Vehiculo', 'Conductor', 'Ruta', 'ServicioTransporte',
        'AsignacionRecurso', 'ServicioEncomienda', 'ManifiestoCarga'
    )),
    id_registro INTEGER NOT NULL,
    tipo_operacion VARCHAR(30) NOT NULL CHECK (tipo_operacion IN (
        'REGISTRO', 'ACTUALIZACION', 'ACTIVACION', 'INACTIVACION',
        'ASIGNACION', 'REASIGNACION', 'CANCELACION', 'INICIO',
        'FIN', 'GENERACION_MANIFIESTO'
    )),
    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    detalle VARCHAR(255)
);




-- 1.13. Entidad Pasaje (Corregida: vinculada con ServicioTransporte, datos de pasajero y embarque)
CREATE TABLE pasaje (
    id_pasaje INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_servicio INTEGER NOT NULL REFERENCES servicio_transporte(id_servicio) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_cliente INTEGER NOT NULL REFERENCES cliente(id_cliente) ON UPDATE CASCADE ON DELETE RESTRICT, -- Cliente comprador/pagador
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT, -- Vendedor
    id_sucursal_origen INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_sucursal_destino INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    documento_pasajero VARCHAR(15) NOT NULL, -- Permite transferencia de titularidad (CU-30) y manifiesto (CU-32)
    nombre_pasajero VARCHAR(150) NOT NULL,
    asiento VARCHAR(10) NOT NULL,
    precio NUMERIC(10,2) NOT NULL CHECK (precio >= 0),
    estado VARCHAR(20) NOT NULL DEFAULT 'emitido' CHECK (estado IN ('reservado', 'emitido', 'postergado', 'anulado', 'embarcado')),
    fecha_hora_salida TIMESTAMPTZ NOT NULL,
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_pasaje_sucursales_distintas CHECK (id_sucursal_origen <> id_sucursal_destino)
);

-- Índice único parcial: Impide vender o reservar el mismo asiento dos veces en el mismo viaje mientras esté activo
CREATE UNIQUE INDEX uq_pasaje_servicio_asiento_activo
ON pasaje (id_servicio, asiento)
WHERE (estado IN ('reservado', 'emitido', 'embarcado'));



-- 3.1. Entidad EventoSeguimiento (Unifica HistorialEstados de J y EventoSeguimiento de I)
CREATE TABLE evento_seguimiento (
    id_evento INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encomienda INTEGER NOT NULL REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_estado INTEGER NOT NULL REFERENCES estado_encomienda(id_estado) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_sucursal INTEGER NOT NULL REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    observacion VARCHAR(255),
    anulado BOOLEAN NOT NULL DEFAULT FALSE,
    motivo_anulacion VARCHAR(255),
    fecha_anulacion TIMESTAMPTZ,
    CONSTRAINT chk_evento_anulacion_coherente CHECK (
        (anulado = FALSE AND motivo_anulacion IS NULL AND fecha_anulacion IS NULL) OR
        (anulado = TRUE AND motivo_anulacion IS NOT NULL AND fecha_anulacion IS NOT NULL AND fecha_anulacion >= fecha_hora)
    )
);

-- 3.2. Entidad Entrega (Confirmación en destino)
CREATE TABLE entrega (
    id_entrega INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encomienda INTEGER NOT NULL UNIQUE REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT, -- Conductor que confirma
    fecha_hora_entrega TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    nombre_receptor VARCHAR(150) NOT NULL,
    tipo_documento_receptor VARCHAR(10) NOT NULL CHECK (tipo_documento_receptor IN ('DNI', 'CE', 'PASAPORTE')),
    numero_documento_receptor VARCHAR(15) NOT NULL
);

-- 3.3. Entidad EvidenciaEntrega (Fotografías de respaldo <= 2 MB)
CREATE TABLE evidencia_entrega (
    id_evidencia INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_entrega INTEGER NOT NULL REFERENCES entrega(id_entrega) ON UPDATE CASCADE ON DELETE CASCADE,
    ruta_archivo VARCHAR(255) NOT NULL UNIQUE,
    tipo_archivo VARCHAR(20) NOT NULL CHECK (tipo_archivo IN ('image/jpeg', 'image/png')),
    tamanio_kb NUMERIC(8,2) NOT NULL CHECK (tamanio_kb > 0 AND tamanio_kb <= 2048),
    fecha_carga TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3.4. Entidad MotivoFallo (Catálogo controlado de incidencias de entrega)
CREATE TABLE motivo_fallo (
    id_motivo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL UNIQUE,
    descripcion VARCHAR(150),
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'inactivo'))
);

-- 3.5. Entidad EntregaFallida
CREATE TABLE entrega_fallida (
    id_entrega_fallida INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encomienda INTEGER NOT NULL REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_motivo INTEGER NOT NULL REFERENCES motivo_fallo(id_motivo) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    numero_intento SMALLINT NOT NULL CHECK (numero_intento >= 1),
    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    observacion VARCHAR(255),
    CONSTRAINT uq_entrega_fallida_intento UNIQUE (id_encomienda, numero_intento)
);

-- 3.6. Entidad TratamientoFallo (Reprogramación o Devolución)
CREATE TABLE tratamiento_fallo (
    id_tratamiento INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_entrega_fallida INTEGER NOT NULL UNIQUE REFERENCES entrega_fallida(id_entrega_fallida) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    tipo_accion VARCHAR(12) NOT NULL CHECK (tipo_accion IN ('reprogramar', 'devolver')),
    nueva_fecha_entrega DATE,
    motivo VARCHAR(255) NOT NULL,
    fecha_registro TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_tratamiento_fecha_reprogramacion CHECK (
        (tipo_accion = 'reprogramar' AND nueva_fecha_entrega IS NOT NULL) OR
        (tipo_accion = 'devolver')
    )
);

-- 3.7. Entidad Notificacion (Cola tolerante a fallos para envío de correos)
CREATE TABLE notificacion (
    id_notificacion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_evento INTEGER NOT NULL REFERENCES evento_seguimiento(id_evento) ON UPDATE CASCADE ON DELETE CASCADE,
    id_cliente INTEGER NOT NULL REFERENCES cliente(id_cliente) ON UPDATE CASCADE ON DELETE RESTRICT,
    tipo_destinatario VARCHAR(12) NOT NULL CHECK (tipo_destinatario IN ('remitente', 'destinatario')),
    correo_destino VARCHAR(100) NOT NULL,
    asunto VARCHAR(150) NOT NULL,
    estado_envio VARCHAR(10) NOT NULL DEFAULT 'pendiente' CHECK (estado_envio IN ('pendiente', 'enviado', 'fallido')),
    intentos SMALLINT NOT NULL DEFAULT 0 CHECK (intentos >= 0 AND intentos <= 5),
    fecha_ultimo_intento TIMESTAMPTZ
);

-- 3.8. Entidad ModeloIA (Registro de modelos predictivos de ETA y Riesgo)
CREATE TABLE modelo_ia (
    id_modelo INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL,
    version VARCHAR(20) NOT NULL,
    tipo_modelo VARCHAR(10) NOT NULL CHECK (tipo_modelo IN ('ETA', 'RIESGO')),
    fecha_entrenamiento DATE NOT NULL,
    metrica_error NUMERIC(6,3) CHECK (metrica_error >= 0),
    estado VARCHAR(10) NOT NULL DEFAULT 'activo' CHECK (estado IN ('activo', 'retirado')),
    CONSTRAINT uq_modelo_ia_nombre_version UNIQUE (nombre, version)
);

-- 3.9. Supertipo Prediccion (Jerarquía Total y Exclusiva: 'E' = ETA, 'R' = Riesgo)
CREATE TABLE prediccion (
    id_prediccion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_encomienda INTEGER NOT NULL REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE CASCADE,
    id_modelo INTEGER NOT NULL REFERENCES modelo_ia(id_modelo) ON UPDATE CASCADE ON DELETE RESTRICT,
    tipo_prediccion CHAR(1) NOT NULL CHECK (tipo_prediccion IN ('E', 'R')),
    fecha_calculo TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    vigente BOOLEAN NOT NULL DEFAULT TRUE
);

-- Índice único parcial: Solo una predicción vigente por encomienda y tipo ('E' o 'R')
CREATE UNIQUE INDEX uq_prediccion_vigente_por_tipo
ON prediccion (id_encomienda, tipo_prediccion)
WHERE (vigente = TRUE);

-- 3.10. Subtipo PrediccionETA
CREATE TABLE prediccion_eta (
    id_prediccion INTEGER PRIMARY KEY REFERENCES prediccion(id_prediccion) ON UPDATE CASCADE ON DELETE CASCADE,
    fecha_estimada_entrega DATE NOT NULL,
    dias_estimados NUMERIC(5,1) NOT NULL CHECK (dias_estimados >= 0)
);

-- 3.11. Subtipo PrediccionRiesgo
CREATE TABLE prediccion_riesgo (
    id_prediccion INTEGER PRIMARY KEY REFERENCES prediccion(id_prediccion) ON UPDATE CASCADE ON DELETE CASCADE,
    nivel_riesgo VARCHAR(10) NOT NULL CHECK (nivel_riesgo IN ('bajo', 'medio', 'alto')),
    probabilidad_retraso NUMERIC(4,3) NOT NULL CHECK (probabilidad_retraso >= 0 AND probabilidad_retraso <= 1)
);

-- 3.12. Entidad Bitacora (Auditoría inmutable del Módulo I)
CREATE TABLE bitacora (
    id_bitacora BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_encomienda INTEGER REFERENCES encomienda(id_encomienda) ON UPDATE CASCADE ON DELETE RESTRICT,
    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo_operacion VARCHAR(30) NOT NULL CHECK (tipo_operacion IN (
        'REGISTRO_EVENTO', 'ANULACION_EVENTO', 'VALIDACION_CLAVE',
        'CONFIRMACION_ENTREGA', 'ENTREGA_FALLIDA', 'REPROGRAMACION',
        'DEVOLUCION', 'EXPORTACION', 'ACCESO_DENEGADO'
    )),
    resultado VARCHAR(10) NOT NULL CHECK (resultado IN ('exitoso', 'fallido')),
    detalle VARCHAR(255)
);

-- 3.13. Entidad ReporteExportado (Auditoría de exportaciones PDF / XLSX del Dashboard)
CREATE TABLE reporte_exportado (
    id_reporte INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario INTEGER NOT NULL REFERENCES usuario(id_usuario) ON UPDATE CASCADE ON DELETE RESTRICT,
    formato VARCHAR(5) NOT NULL CHECK (formato IN ('PDF', 'XLSX')),
    fecha_generacion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    fecha_desde DATE NOT NULL,
    fecha_hasta DATE NOT NULL,
    id_sucursal INTEGER REFERENCES sucursal(id_sucursal) ON UPDATE CASCADE ON DELETE RESTRICT,
    id_ruta INTEGER REFERENCES ruta(id_ruta) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT chk_reporte_rango_fechas CHECK (fecha_hasta >= fecha_desde)
);


-- 4.1. Vista de compatibilidad para 'historial_estados' (Módulo J) apuntando a 'evento_seguimiento'
CREATE OR REPLACE VIEW vw_historial_estados AS
SELECT
    id_encomienda,
    id_estado,
    fecha_hora,
    observacion,
    id_sucursal,
    id_usuario
FROM evento_seguimiento
WHERE anulado = FALSE;

-- 4.2. Vista de Encomienda con sus atributos derivados (peso_total_kg y estado_actual)
CREATE OR REPLACE VIEW vw_encomienda_resumen AS
SELECT
    e.id_encomienda,
    e.codigo_encomienda,
    e.fecha_registro,
    e.modalidad_pago,
    e.monto_total,
    e.id_remitente,
    e.id_destinatario,
    e.id_sucursal_origen,
    e.id_sucursal_destino,
    COALESCE(SUM(GREATEST(p.peso_kg, p.peso_volumetrico_kg)), 0)::NUMERIC(10,2) AS peso_total_kg,
    (
        SELECT ee.nombre
        FROM evento_seguimiento es
        JOIN estado_encomienda ee ON es.id_estado = ee.id_estado
        WHERE es.id_encomienda = e.id_encomienda AND es.anulado = FALSE
        ORDER BY es.fecha_hora DESC, es.id_evento DESC
        LIMIT 1
    ) AS estado_actual
FROM encomienda e
LEFT JOIN paquete p ON p.id_encomienda = e.id_encomienda
GROUP BY e.id_encomienda;



CREATE INDEX idx_encomienda_remitente ON encomienda(id_remitente);
CREATE INDEX idx_encomienda_destinatario ON encomienda(id_destinatario);
CREATE INDEX idx_encomienda_origen_destino ON encomienda(id_sucursal_origen, id_sucursal_destino);
CREATE INDEX idx_servicio_transporte_ruta_salida ON servicio_transporte(id_ruta, fecha_hora_salida);
CREATE INDEX idx_evento_seguimiento_encomienda_fecha ON evento_seguimiento(id_encomienda, fecha_hora DESC);
CREATE INDEX idx_notificacion_estado_pendiente ON notificacion(estado_envio) WHERE estado_envio = 'pendiente';



-- Roles fijos del sistema (Módulo J)
INSERT INTO rol (nombre, descripcion) VALUES
('Administrador', 'Control total de usuarios, terminales, flota, rutas y analítica'),
('Vendedor', 'Atención en ventanilla: clientes, encomiendas, pagos y pasajes'),
('Conductor', 'Operación de servicios de transporte, control de embarque y entregas');

-- Estados de encomienda unificados (Módulos J e I)
INSERT INTO estado_encomienda (nombre, descripcion) VALUES
('Registrada', 'Encomienda registrada en sucursal de origen'),
('Pagada', 'Encomienda con pago confirmado o validado'),
('En tránsito', 'Encomienda en traslado dentro de un servicio de transporte activo'),
('En sucursal de destino', 'Encomienda recepcionada en el terminal de destino'),
('En reparto', 'Encomienda asignada a conductor para entrega final'),
('Entregada', 'Encomienda entregada exitosamente con validación de clave y evidencia'),
('Entrega fallida', 'Intento de entrega no concretado por incidencia'),
('Reprogramada', 'Encomienda con nueva fecha programada de entrega'),
('En devolución', 'Encomienda en retorno hacia la sucursal de origen'),
('Anulada', 'Encomienda cancelada antes de su despacho');

-- Estados del servicio de transporte (Módulo K)
INSERT INTO estado_servicio (nombre, descripcion) VALUES
('programado', 'Servicio creado con horario, ruta y recursos asignados'),
('en curso', 'Vehículo en ruta tras el inicio confirmado por el conductor'),
('finalizado', 'Recorrido concluido en la sucursal de destino'),
('cancelado', 'Servicio anulado antes de su ejecución con liberación de recursos');

-- Motivos de fallo de entrega (Módulo I)
INSERT INTO motivo_fallo (nombre, descripcion) VALUES
('Destinatario ausente', 'No se encontró al receptor en el punto o momento de entrega'),
('Dirección incorrecta', 'Datos de ubicación insuficientes o erróneos'),
('Rechazo del receptor', 'El destinatario se negó a recibir la encomienda'),
('Clave incorrecta', 'El receptor no proporcionó la clave secreta de entrega válida'),
('Documento no coincide', 'El documento de identidad presentado no corresponde al receptor');

COMMIT;
