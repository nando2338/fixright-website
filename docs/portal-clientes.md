# Portal de clientes ("Mi obra")

Vive en `https://fixrightga.com/portal.html`. Mientras `portal-config.js` esté vacío,
muestra una obra inventada que no guarda nada. Con Supabase conectado, el ejemplo
sigue en `portal.html?ejemplo`.

## Cómo funciona

- **Equipo:** entra con correo y contraseña en `portal.html#equipo`, crea la obra y carga
  avances, fotos, videos, estimados y pagos. En "Datos y acceso" pone el número de
  factura y los últimos 4 números del teléfono del cliente.
- **Cliente:** entra con esos dos datos (así lo pidió el dueño) y ve solo su obra. Puede
  enviar sugerencias. No puede cambiar montos, avances ni fotos.
- **Bloqueo por intentos:** lo cuenta la base de datos (`fr_login`), no la página. Cinco
  fallos seguidos cierran la factura una hora; diez, hasta que el equipo toque
  "Desbloquear". Una misma conexión puede fallar 20 veces al día.
- **Riesgo aceptado:** cuatro números son una clave corta. Quien conozca la factura y el
  teléfono de un cliente puede ver su obra. No guardar allí códigos de acceso a la casa.
- Al cambiar o quitar los datos de entrada se cierran las sesiones abiertas de ese cliente.
- **Balance:** estimados aprobados menos pagos registrados. Los estimados por aprobar
  no suman. El avance es el del reporte con la fecha más reciente.

## Conectar Supabase

1. Usar el proyecto que ya existe en la organización "FixRight Home Renovations LLC" de
   Supabase. Revisado el 24 de diciembre: plan gratis, sin usuarios y con una sola tabla,
   `fixright_booking_slots`, vacía, que no choca con las del portal.
2. En SQL Editor, ejecutar una vez `fixright-home-renovations/supabase/fixright.sql`.
3. En Authentication:
   - Apagar el registro libre ("Allow new users to sign up").
   - Contraseña mínima: 10 caracteres.
4. Crear la cuenta del dueño en Authentication > Users y agregarla al equipo:
   `insert into public.fr_staff(user_id) select id from auth.users where email='CORREO';`
   Así se agrega también a cualquier otra persona del equipo.
5. En Netlify, guardar `FIXRIGHT_SUPABASE_URL` y `FIXRIGHT_SUPABASE_SECRET_KEY`
   (la clave secreta, marcada como secreta). **Nunca va en el repositorio.**
6. En `fixright-home-renovations/dist/portal-config.js`, poner la URL y la clave
   *publishable*, que es pública.
7. Probar en una vista previa, con dos obras y dos clientes de prueba, que cada uno vea
   solo la suya, incluidas las fotos. Después, publicar.

## Límites del plan gratis de Supabase (consultado el 24 de diciembre de 2026)

1 GB de archivos, 50 MB por archivo, sin copias de seguridad automáticas y el proyecto
se pausa tras una semana sin uso. El plan Pro cuesta desde 25 dólares al mes: 100 GB,
copias diarias y sin pausa. El límite de 50 MB está en `portal-data.js` (`MAX_FILE`),
en los textos de `portal.js` y en el SQL.
