# Citas de la página en Google Calendar

El chat y el formulario agendan visitas en el calendario "FixRight – Visitas y
estimados", el mismo donde agenda Luna por teléfono (Retell). Está apagado hasta
configurar las variables de abajo; mientras tanto, cada solicitud llega al
equipo "por confirmar".

## Cómo funciona

1. Se revisa que la hora sea válida: lunes a viernes, inicio de 9:00 a. m. a
   4:00 p. m., bloques de 60 minutos, hasta 90 días.
2. Netlify Blobs reserva ese horario un momento, para que dos solicitudes de la
   página no lo tomen a la vez.
3. Se consulta el calendario, se crea la cita y se libera la reserva temporal.
4. El equipo recibe el aviso de siempre, marcado "CITA YA AGENDADA".

El calendario es el registro: si el equipo borra o mueve una cita, el horario
queda libre. Si Google no responde al crear la cita, el horario queda bloqueado
y la solicitud llega "por confirmar", para que una persona revise.

**Límite conocido:** Luna escribe directo en el calendario. Si una llamada y la
página piden la misma hora en el mismo segundo, podrían quedar dos citas.

## Configuración

1. En Google Cloud, activar Google Calendar API y crear una cuenta de servicio
   con una clave JSON.
2. En Google Calendar, compartir el calendario con el correo de esa cuenta de
   servicio, con permiso para hacer cambios en eventos.
3. En Netlify, crear estas variables solo para el entorno correspondiente:

| Variable | Valor |
| --- | --- |
| `FIXRIGHT_BOOKING_CONTEXT` | `production` (o `deploy-preview`) |
| `FIXRIGHT_AVAILABILITY_ENABLED` | `true` |
| `FIXRIGHT_BOOKING_ENABLED` | `true` |
| `FIXRIGHT_GOOGLE_CALENDAR_ID` | ID del calendario |
| `FIXRIGHT_GOOGLE_SERVICE_ACCOUNT` | contenido del archivo JSON (secreto) |
| `FIXRIGHT_BOOKING_DIGEST_SECRET` | texto al azar de 32 caracteres o más (secreto) |

En los sitios de prueba usar el calendario "FixRight – PRUEBAS de reservas".
Un cambio de variables necesita un nuevo despliegue. Para apagar las citas:
`FIXRIGHT_BOOKING_ENABLED=false` y volver a desplegar.

`FIXRIGHT_BOOKING_TOKEN` solo hace falta si otro sistema usa la acción `book`.

## Antes de darlo por terminado

Probar en la página con datos de prueba: una cita por el chat, otra por el
formulario, un horario ocupado y borrar una cita para ver que se libere.
