# Portal de clientes ("Mi obra")

Vive en `https://fixrightga.com/portal.html`. Mientras `portal-config.js` esté vacío,
muestra una obra inventada que no guarda nada. Con Supabase conectado, el ejemplo
sigue en `portal.html?ejemplo`, sin ningún enlace que lleve allí: solo sirve para probar.

## Cómo funciona

- **Administrador:** entra con correo y contraseña en `portal.html#equipo`. Crea el perfil
  de cada cliente (nombre, teléfono, factura y obra) y carga avances, fotos, videos,
  estimados y pagos. El teléfono completo solo lo ve el administrador.
- **Dueño:** el primer administrador (`fr_staff.owner`). Siempre abre todo. Solo él ve "Personas con
  acceso", donde da, cambia y quita el acceso de otros. El enlace que se crea sirve una vez y vence en una hora; no se envía
  ningún correo. El mismo botón sirve si un administrador olvida su contraseña. Si la olvida
  el dueño, se cambia en Supabase, en Authentication > Users.
- **Permisos por persona:** el dueño marca qué puede abrir cada una (`fr_staff.parts`): `clientes`
  (obras, datos del cliente y su entrada), `avances` (avances, fotos y videos), `pagos` (estimados,
  sus PDF, pagos y balance), `sugerencias` e `inventario`. Los hace cumplir la base de datos
  (`fr_private.may`, en `permisos.sql`), no solo la página, y un cambio vale al instante. Quien tiene
  cualquiera de las cuatro primeras ve el nombre, la dirección y las fechas de todas las obras. La
  lista de partes está en `permisos.sql`, `portal-data.js` y `portal-staff.mjs`; una prueba compara las tres.
- **Estimados:** `portal.html#estimados`, para quien tenga la parte `pagos`. Se guardan en `fr_estimates`
  con renglones (`items`); la base de datos calcula el total (`estimados.sql`). Un borrador (`draft`)
  solo lo ve el equipo. Los estimados de antes, con monto a mano o PDF, siguen igual.
  "Estimado de piso" hace las preguntas (`floorSurvey` en `portal.js`) y `floorLines`, en
  `portal-data.js`, las convierte en renglones. Los últimos precios se recuerdan solo en ese aparato.
  Para alguien nuevo se crea también la obra, sin factura ni entrada; eso necesita además la parte `clientes`.
  El PDF lo dibuja `estimate-pdf.js` en el mismo aparato, con la librería jsPDF 4.2.1 (licencia MIT), copiada
  sin cambios en `dist/`. Solo admite letras del español y el inglés; quita emojis.
- **Inventario:** `portal.html#inventario`, para el dueño y quien tenga esa parte. Usa la tabla `fr_inventory`,
  que se crea con `fixright-home-renovations/supabase/inventario.sql`. Los botones −1 y +1 suman
  en la base de datos (`fr_inventory_move`), para que dos personas a la vez no se borren la cuenta.
  `#inventario/almacen` muestra el almacén como una hoja de cálculo: letras para las columnas,
  números para las filas. El tamaño (`fr_warehouse`) se cambia allí mismo, hasta Z99.
- **Empleado:** el rol existe en la base de datos (`fr_staff.role`), sin ningún permiso.
  Falta que el dueño decida qué puede ver y hacer, y construir sus perfiles.
- **Cliente:** entra con el número de su factura y los últimos 4 números de su teléfono (así lo
  pidió el dueño) y ve solo su obra. Puede
  enviar sugerencias. No puede cambiar montos, avances ni fotos.
- **Bloqueo por intentos:** lo cuenta la base de datos (`fr_login`), no la página. Cinco
  fallos seguidos cierran la factura una hora; diez, hasta que el equipo toque
  "Desbloquear". Una misma conexión puede fallar 20 veces al día.
- **Riesgo aceptado:** cuatro números son una clave corta. Quien conozca la factura y el
  teléfono de un cliente puede ver su obra. No guardar allí códigos de acceso a la casa.
- Al cambiar o quitar los datos de entrada se cierran las sesiones abiertas de ese cliente.
- **Balance:** estimados aprobados menos pagos registrados. Los estimados por aprobar
  no suman. El avance es el del reporte con la fecha más reciente.

## Conexión con Supabase

Hecho el 24 de diciembre de 2026 en el proyecto de la organización "FixRight Home
Renovations LLC":

- Se ejecutó `fixright-home-renovations/supabase/fixright.sql`.
- Se apagó el registro libre ("Allow new users to sign up").
- La URL y la clave *publishable*, que son públicas, están en `portal-config.js`.

- El dueño guardó `FIXRIGHT_SUPABASE_SECRET_KEY` en Netlify, en producción y vistas previas,
  marcada como secreta. **Nunca va en el repositorio.**
- La cuenta del dueño quedó como administradora. En una instalación nueva, crear su usuario en
  Authentication > Users y ejecutar:
  `insert into public.fr_staff(user_id,role) select id,'admin' from auth.users where email='CORREO';`
- Después se ejecuta `fixright-home-renovations/supabase/administradores.sql`, que lo deja como dueño,
  luego `inventario.sql`, luego `permisos.sql` y luego `estimados.sql`.

Probado el mismo día con clientes inventados: cada uno vio solo su obra y sus fotos. El
detalle está en [ESTADO.md](ESTADO.md). El portal no borra obras completas: se borran en Supabase.

## Límites del plan gratis de Supabase (consultado el 24 de diciembre de 2026)

1 GB de archivos, 50 MB por archivo, sin copias de seguridad automáticas y el proyecto
se pausa tras una semana sin uso. El plan Pro cuesta desde 25 dólares al mes: 100 GB,
copias diarias y sin pausa. El límite de 50 MB está en `portal-data.js` (`MAX_FILE`),
en los textos de `portal.js` y en el SQL.
