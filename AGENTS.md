# Instrucciones para cualquier IA que trabaje en este repositorio

Sitio web y recepcionista virtual de FixRight Home Renovations LLC (Atlanta).
El dueño escribe en español: respóndele en español y con palabras sencillas.

## Antes de empezar

1. Lee [docs/ESTADO.md](docs/ESTADO.md): qué está hecho, en qué vamos y qué falta.
2. Revisa los últimos commits y los pull requests abiertos. Otra IA pudo haber
   trabajado después de la última actualización del registro.

## Al terminar cada cambio

Actualiza `docs/ESTADO.md` en el mismo pull request que el cambio:

- Corrige las secciones "Cómo está hoy" y "Qué falta" para que digan la verdad.
- Agrega una entrada arriba en "Historial": fecha, qué cambió, enlace y qué quedó pendiente.
- Anota solo lo que comprobaste. Si algo no se probó, escríbelo así.
- Incluye también lo que se cambie fuera del repositorio (Retell, Netlify,
  Supabase, Google Calendar), porque aquí no queda rastro de eso.

## Reglas

- **Este repositorio es público.** Nunca escribas claves, tokens, correos
  personales ni datos de clientes, tampoco en el registro.
- `main` se publica solo en https://fixrightga.com mediante Netlify. Trabaja en
  una rama y une los cambios con un pull request.
- No actives las citas automáticas en producción sin completar
  [docs/shared-booking.md](docs/shared-booking.md) y sin la aprobación del dueño.
- La recepcionista no inventa precios ni dice que una cita quedó agendada si no
  entró en Google Calendar.
- El sitio es bilingüe: cada texto va en español y en inglés.

## Dónde está cada cosa

| Qué | Dónde |
| --- | --- |
| Páginas publicadas | `fixright-home-renovations/dist/` |
| Chat de Luna y Toby en la página | `fixright-home-renovations/dist/fixright-ai.js` |
| Respuestas de IA del chat | `netlify/functions/fixright-chat.mjs` |
| Sugerencias de dirección (formulario y chat) | `fixright-home-renovations/dist/address-suggest.js`, `netlify/functions/fixright-address.mjs`, `netlify/lib/address-suggest.mjs` |
| Avisos de llamadas de Luna | `netlify/functions/fixright-luna-alert.mjs`, `netlify/lib/luna-alert.mjs` |
| Visitas pedidas en el chat | `netlify/lib/chat-visit.mjs` |
| Citas en Google Calendar (encendidas en producción) | `netlify/functions/fixright-booking.mjs`, `netlify/lib/booking*.mjs`, `netlify/lib/request-delivery.mjs` |
| Portal de clientes ("Mi obra") | `fixright-home-renovations/dist/portal*`, `netlify/functions/fixright-portal-login.mjs`, `netlify/lib/portal-login.mjs`, `netlify/functions/fixright-portal-staff.mjs`, `netlify/lib/portal-staff.mjs`, [docs/portal-clientes.md](docs/portal-clientes.md) |
| Base de datos (SQL) | `fixright-home-renovations/supabase/` |
| Voz y guion telefónico de Luna | Retell, fuera de este repositorio |
| Claves y variables | Netlify, fuera de este repositorio |

## Pruebas

`npm install` y `node --test tests/*.mjs`. Si cambias el SQL del portal, también
`bash tests/portal-access.sh` (necesita PostgreSQL instalado; usa una base temporal).
