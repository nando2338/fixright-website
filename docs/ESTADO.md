# Estado del proyecto FixRight

Última actualización: 22 de diciembre de 2026 (hora de Atlanta).
Las reglas para actualizar este registro están en [AGENTS.md](../AGENTS.md).

## Cómo está hoy

| Parte | Estado |
| --- | --- |
| Página, https://fixrightga.com | Publicada. Todas las secciones abren. |
| Formulario de visitas y estimados | Publicado. No se envió una solicitud de prueba en esta revisión. |
| Chat con Luna y Toby | Funciona con IA. Probado en español (Luna) y en inglés (Toby). |
| Avisos por llamadas de Luna | Encendidos. El código viene en modo de prueba, donde los clientes reales no generan aviso. Falta comprobar el modo configurado en Netlify y que el aviso llegue. |
| Citas automáticas | Bloqueadas a propósito en producción. El equipo confirma cada visita. |
| Portal de clientes ("Mi obra") | Solo muestra datos de ejemplo. Falta conectarlo a Supabase. |
| Voz y guion telefónico de Luna | Están en Retell. No se han revisado para este registro. |

## Qué falta

1. **Avisos de llamadas:** hacer una llamada diciendo "prueba interna" y
   comprobar que llegue el aviso. Después, activar los avisos reales en Netlify
   (`FIXRIGHT_LUNA_ALERTS_LIVE`). Mientras tanto, revisar las llamadas en Retell.
2. **Citas automáticas:** conectar y probar Google Calendar siguiendo
   [shared-booking.md](shared-booking.md). Requiere un cambio de código revisado.
3. **Portal de clientes:** conectar Supabase y probar que cada cliente vea solo
   su obra, antes de dar acceso.
4. **Documentación:** `fixright-home-renovations/README.md` todavía dice que el
   chat funciona con respuestas locales. Ya usa IA.

## Historial

Lo más reciente va arriba.

### 22 de diciembre de 2026

- Se creó este registro y `AGENTS.md`. Se revisó el sitio publicado y pasaron
  las 24 pruebas automáticas.
- Se publicaron los avisos por llamadas de Luna, en modo de prueba
  ([PR 2](https://github.com/nando2338/fixright-website/pull/2)).
  Pendiente: probarlos con una llamada.
- Se preparó el icono de la pestaña del navegador (la casa y el martillo del
  logo) en todas las páginas, más el icono para la pantalla de inicio del
  teléfono. Antes no había ninguno y el navegador mostraba una "F". Archivos:
  `favicon.ico`, `favicon.png` y `apple-touch-icon.png` en
  `fixright-home-renovations/dist/`. Probado en una copia local; se publica al
  unir su pull request.

### 21 de diciembre de 2026

- Se mejoraron las solicitudes de visita en el formulario y el chat, y se
  preparó el sistema de citas, que quedó bloqueado en producción
  ([PR 1](https://github.com/nando2338/fixright-website/pull/1)).

### 20 de diciembre de 2026

- Se puso el teléfono del negocio, (786) 956-7489, en el sitio y en las
  respuestas del chat, y se separó el chat de texto del teléfono.

### 19 de diciembre de 2026

- Se conectaron Luna y Toby a la IA.
- Se creó el formulario bilingüe de estimados y visitas.
- Horario de visitas: lunes a viernes, de 9 a. m. a 5 p. m., con 30 minutos de
  visita y 30 de traslado.

### 14 de diciembre de 2026

- Se guardó el sitio en este repositorio.
