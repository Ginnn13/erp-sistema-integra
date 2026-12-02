# Integra Envíos

Portal público y ERP privado para transporte interprovincial y encomiendas. Next.js usa PostgreSQL de Neon desde el servidor.

| Ruta | Uso |
| --- | --- |
| `/` | Portal público |
| `/rastreo` | Consulta de estado e historial por código de guía |
| `/terminales` | Directorio de terminales activos |
| `/salidas` | Horarios de servicios programados con recursos asignados |
| `/login` | Acceso de personal con una cuenta existente |
| `/admin` y `/admin/<sección>` | Gestión de operaciones J, K e I, según el rol |

El panel valida la sesión en el servidor. Cada operación vuelve a comprobar la cuenta activa y los permisos de su rol. El rastreo público devuelve el estado, las fechas y los terminales del envío. Las credenciales y la conexión a Neon se mantienen en el servidor.

## Ejecutar en el equipo local

Requiere Node.js 22 o posterior y la base PostgreSQL de Integra.

1. Ejecuta `npm ci`.
2. Copia `.env.example` a `.env.local` si todavía no existe.
3. Configura `DATABASE_URL` con la URL de Neon. Genera un secreto aleatorio con `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` y úsalo como `SESSION_SECRET`.
4. Ejecuta `npm run dev` y abre [127.0.0.1:3000](http://127.0.0.1:3000).
5. Genera una contraseña : node -e "console.log(require('bcryptjs').hashSync('12345678', 10))"
Si la base ya tiene el esquema y cuentas activas, inicia sesión con una de esas cuentas. En una base vacía, ejecuta `db/schema.sql` una sola vez y crea una cuenta de operaciones con el comando:

```powershell
npm run usuario -- correo@empresa.pe DNI "Nombre" "Apellido" "Administrador"
```

El comando lee `INTEGRA_PASSWORD` del entorno. Usa un DNI de ocho dígitos y una contraseña propia. También acepta los roles `Vendedor` y `Conductor`. Vincula la cuenta a la ficha del conductor para asignarle sus servicios.

## Despliegue

Configura `DATABASE_URL`, `SESSION_SECRET` y `APP_ORIGIN` como variables privadas del servicio Node.js. `APP_ORIGIN` debe ser el origen HTTPS público, como `https://envios.empresa.pe`. Usa `npm ci` y `npm run build` en el paso de compilación y `npm start` para servir la aplicación. El proveedor puede asignar el puerto mediante `PORT`.

Usa una credencial de Neon rotada antes de publicar. Despliega inicialmente un proceso de aplicación, porque los límites de intentos se mantienen en memoria por proceso. Las cuentas desactivadas y los cambios de contraseña se comprueban al validar la sesión.

## Operación

- **J** gestiona clientes, terminales, tarifas, encomiendas, cotizaciones, comprobantes, reservas y embarque.
- **K** administra flota, conductores, rutas, servicios, asignaciones, carga, manifiestos y bitácora.
- **I** administra entregas con clave, eventos, incidencias, reprogramaciones, devoluciones y analítica.
- Los pagos y comprobantes registran operaciones internas. Las guías y comprobantes pueden imprimirse o guardarse como PDF. Los manifiestos y resúmenes analíticos se descargan en CSV.

## Imagen de portada

Se generó con la herramienta integrada ImageGen y se guarda en `public/images/transporte-andino.webp`. Prompt utilizado:

> Create a photorealistic landscape website hero photograph for a Peruvian intercity parcel and transportation business. At blue hour shortly after sunrise, a modern white medium-duty unbranded box truck drives on a well-maintained Peruvian mountain highway, heading down the road into coastal Andean foothills, expansive layers of dusty mountains, distant soft haze and cool teal-blue shadows, believable road markings. Premium commercial editorial photography, restrained muted slate and warm sandstone colors, natural lens and lighting. Place the truck on the right half, medium scale, three-quarter rear view, with breathing room around it. Frame in widescreen landscape 16:9, keep center right usable when cropped, road and dark terrain across left area with clean negative space. No text, no logos, no readable plates, no UI, no watermark.
