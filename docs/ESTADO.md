# Estado del proyecto FixRight

Última actualización: 2 de enero de 2027 (hora de Atlanta).
Las reglas para actualizar este registro están en [AGENTS.md](../AGENTS.md).

## Cómo está hoy

| Parte | Estado |
| --- | --- |
| Página, https://fixrightga.com | Publicada. Todas las secciones abren. |
| Formulario de visitas y estimados | Publicado. Visitas y estimados piden fecha. Si el cliente elige una hora exacta, la cita entra en Google Calendar y el equipo recibe el aviso. Con "Cualquier horario disponible" solo llega la solicitud y el equipo pone la hora. |
| Sugerencias de dirección | Salen en el formulario de visitas y estimados, y en el chat de Luna y Toby cuando pregunta la dirección. Solo buscan en el área metropolitana de Atlanta. La clave está en Netlify (`FIXRIGHT_GEOAPIFY_KEY`). Sin ella, o si el servicio falla, la dirección se escribe a mano como siempre. |
| Chat con Luna y Toby | Funciona con IA. Pregunta los datos, ofrece solo horarios libres y agenda visitas y estimados en Google Calendar sin usar el formulario. Confirma sin consultar: cocinas, baños, sótanos, pisos y cerámica, pintura y drywall, papel tapiz, molduras, puertas y clósets. |
| Trabaja con nosotros | El formulario de "Nosotros" (`about.html#trabaja`) envía la solicitud a Netlify como `fixright-work-applications`, con hasta cinco fotos. Cada solicitud llega al correo del negocio. |
| Avisos por llamadas de Luna | Encendidos. El código viene en modo de prueba, donde los clientes reales no generan aviso. Falta comprobar el modo configurado en Netlify y que el aviso llegue. |
| Citas desde la página | **Encendidas** desde el 22 de diciembre, con aprobación del dueño. Para apagarlas, ver [shared-booking.md](shared-booking.md). |
| Citas desde el teléfono (Luna) | La versión publicada en Retell (V0) **sí agenda**, directo en Google Calendar y sin pasar por este repositorio. Probado por chat en Retell, no con una llamada. |
| Calendario | "FixRight – Visitas y estimados", en la cuenta de Google del negocio. Sus citas se ven en rojo (lo pidió el dueño el 22 de diciembre). No aparece en la cuenta personal del dueño. |
| Portal de clientes ("Mi obra") | Publicado. El cliente ve avances, fotos, videos, estimados, pagos y balance, y envía sugerencias. El equipo carga todo desde la misma página. Las tablas ya están en Supabase. La clave está en Netlify. El dueño puede agregar a otros administradores. El cliente entra con número de factura y los últimos 4 números de su teléfono. |
| Inventario de herramientas y materiales | Publicado dentro del portal (`portal.html#inventario`), solo para administradores. Las tablas ya están en Supabase. |
| Estimados hechos en el portal | Publicado. Sección "Estimados" (`portal.html#estimados`), con el estimado de piso que pregunta medidas y precios. Cada estimado se descarga en PDF o se comparte desde el teléfono. Las tablas ya están en Supabase. |
| Permisos por persona en el portal | Publicado. El dueño marca en "Personas con acceso" qué partes abre cada una y lo cambia cuando quiera. La base de datos lo hace cumplir. |
| Perfil de Google Business | Verificado, en la cuenta de Google del negocio. Muestra https://fixrightga.com, el teléfono del negocio y once ciudades de Georgia. En la cuenta personal del dueño hay tres perfiles repetidos sin verificar. |
| Voz y guion telefónico de Luna | Están en Retell. Publicada: V0. Hay dos borradores sin publicar, V1 y V2. **V2 prohíbe agendar**: publicarla tal como está apagaría las citas por teléfono. |

## Qué falta

1. **Avisos de llamadas:** hacer una llamada diciendo "prueba interna" y
   comprobar que llegue el aviso. Después, activar los avisos reales en Netlify
   (`FIXRIGHT_LUNA_ALERTS_LIVE`). Mientras tanto, revisar las llamadas en Retell.
2. **Citas desde la página:** borrar las citas de prueba y comprobar que al borrar
   una se libere su horario. Confirmar que el aviso de una cita agendada llegue al correo.
3. **Textos de Luna en Retell:** en V0, la función de agendar todavía dice que es
   un borrador que no debe usarse con clientes, y Luna dice que la fecha está
   "pendiente" aunque ya la agendó. Hay que aclarar ambos textos y probar con una llamada.
4. **Portal de clientes:** los perfiles de empleados, cuando el dueño decida
   qué pueden ver. Detalles en [portal-clientes.md](portal-clientes.md).
5. **Inventario:** que el dueño agregue su primera herramienta con su propia sesión; esa
   parte se probó en una copia de la base, no en la real.
6. **Permisos por persona:** que el dueño agregue a la primera persona con su propia sesión. Con el
   Supabase real falta probar las pantallas y el enlace de invitación con casillas.
7. **Estimados en el portal:** que el dueño haga el primero de piso con su sesión y diga qué cambiar. Comprobar en su teléfono "Compartir PDF" y "Descargar PDF".
   Después, hacer las preguntas de los demás trabajos.
8. **Documentación:** `fixright-home-renovations/README.md` todavía dice que el
   chat funciona con respuestas locales. Ya usa IA.
9. **Trabaja con nosotros:** borrar en Netlify las dos solicitudes de prueba
   ("Prueba Interna") cuando el dueño lo apruebe.
10. **Página en Google:** desde el 29 de diciembre Google puede mostrarla. Falta comprobar que
   aparezca en las búsquedas; puede tardar días o semanas.
11. **Perfil de Google Business:** que el dueño confirme el horario (hoy dice lunes a viernes de
    5 AM a 7 PM y sábado de 5 AM a 6 PM) y diga qué hacer con los tres perfiles repetidos.
    Comprobar que Google publique el servicio de papel tapiz y la descripción nueva.

## Historial

Lo más reciente va arriba.

### 2 de enero de 2027

- Al dueño le gustó el estimado y pidió descargarlo en PDF en el celular o compartirlo con un número o
  un contacto. Cada estimado tiene ahora "Compartir PDF", que abre el menú del teléfono para elegir el
  contacto y la aplicación (Mensajes, WhatsApp, correo), y "Descargar PDF". Lleva el logo. El PDF se crea
  en el mismo aparato, sin enviarlo a ningún servicio. El cliente tiene los mismos botones en su obra.
  Donde el navegador no permite compartir archivos solo sale "Descargar PDF".
  - Probado en Chromium, en español en tamaño de teléfono y en inglés en computadora: descargar, un
    estimado de tres páginas, y compartir con un menú simulado.
  - Sin probar: el menú de compartir de un teléfono de verdad.

### 30 de diciembre de 2026

- El dueño pidió hacer los estimados en el portal, empezando por uno de piso que pida las medidas y
  pregunte todo lo necesario. Se construyó la sección "Estimados": el de piso pregunta medidas por
  cuarto, tipo de piso, quién compra el material, y si hay que quitar, nivelar, mover muebles, poner
  zócalos, transiciones o escalera. Con eso arma los renglones y el total. "Otro trabajo" empieza en
  blanco. Los precios los pone el dueño; el portal no trae ninguno. El botón
  "Generar estimado" (lo pidió el dueño) lo arma con el logo de FixRight. Queda como borrador, que el
  cliente no ve, y se puede guardar en PDF.
  - Probado: pruebas automáticas; reglas en un PostgreSQL temporal (el cliente no ve borradores ni
    cambia montos, y el total siempre es la suma de los renglones); y las pantallas, en español en
    tamaño de teléfono y en inglés en computadora, con datos de ejemplo y contra una copia local de
    la base con PostgREST.
  - Con la aprobación del dueño se ejecutó `estimados.sql` en el Supabase real. Comprobado allí con
    datos inventados, en una prueba que se deshizo sola: el total salió de los renglones y el cliente
    no vio el borrador, pero sí el estimado ya mostrado.
  - Sin probar: hacer uno con la sesión del dueño en la página real y guardar el PDF desde un
    teléfono de verdad.

### 29 de diciembre de 2026

- A pedido del dueño se actualizó el perfil de Google Business (fuera del repositorio). El sitio web
  era una dirección vieja que Google había rechazado; ahora es https://fixrightga.com. En las áreas
  de servicio decía Duluth, Minnesota, y ahora dice Duluth, Georgia. Google aprobó los dos cambios.
  Se agregó el servicio "Wallpaper installation / Papel tapiz", que quedó en revisión de Google.
  No se cambiaron el horario, las fotos ni los perfiles repetidos.
- El dueño aprobó una descripción nueva para el perfil, que menciona cocinas, baños, sótanos y papel
  tapiz y conserva los demás servicios. Se guardó y quedó en revisión de Google.
- Con la aprobación del dueño, la portada, Servicios, Proyectos, Nosotros y el formulario ya no
  llevan `noindex`, así que Google puede mostrarlos. `portal.html` y `demo.html` siguen ocultos.
  También se quitaron los textos de "Vista previa" y "Vista privada" de esas páginas.
  Probado en una copia local: las cinco páginas abren y el portal sigue oculto.

### 25 de diciembre de 2026

- A pedido del dueño se quitó "Ver una obra de ejemplo" de la entrada de "Mi obra". La dirección
  `portal.html?ejemplo` sigue sirviendo para probar cambios, sin enlace desde la página.
  Revisado en Chromium: la entrada de clientes y la del equipo, en español e inglés.

### 24 de diciembre de 2026

- El dueño quiere decidir a qué partes del portal da acceso cada vez. "Administradores" ahora se
  llama "Personas con acceso": al agregar a alguien se marcan casillas (clientes y datos de la obra;
  avances, fotos y videos; estimados, pagos y balance; sugerencias; herramientas y materiales), y se
  pueden cambiar después. Quien ya era administrador conserva todo hasta que el dueño lo cambie.
  En `portal.html?ejemplo` se puede probar con personas inventadas y ver la pantalla de cada una.
  - Probado: pruebas automáticas; las 32 combinaciones de casillas en un PostgreSQL temporal, leyendo
    y escribiendo en cada parte; y las pantallas en tamaño de teléfono y de computadora.
  - Con la aprobación del dueño se ejecutó `permisos.sql` en el Supabase real. Comprobado allí con una
    persona inventada con avances e inventario, en una prueba que se deshizo sola: vio obras, avances y
    almacén; no vio pagos, estimados, clientes ni sugerencias, ni pudo cambiar sus propios permisos.
  - Sin probar con el Supabase real: las pantallas con una sesión abierta y el enlace de invitación.
- El dueño pidió un inventario de las herramientas y los materiales. Se construyó en el portal
  (`portal.html#inventario`), con un botón en la lista de clientes. De cada herramienta guarda
  cantidad, estado, dónde está o quién la tiene y una nota. De cada material, cantidad, en qué
  se cuenta, dónde está y desde qué cantidad hay que comprar más; "Por comprar" muestra los que
  llegaron a ese punto. El dueño pidió además posiciones como en una hoja de cálculo (A1, B3):
  "Almacén" es una cuadrícula donde se toca una posición para ver qué hay o agregar algo. Empieza
  de A1 a F6 y el tamaño se cambia en el portal. Los perfiles de empleados quedan para después (lo pidió el dueño).
  - Probado: pruebas automáticas; permisos en un PostgreSQL temporal (un cliente, un empleado y
    alguien sin sesión no ven ni cambian nada); y las pantallas con datos de ejemplo, en español
    en tamaño de teléfono y en inglés en computadora.
  - Con la aprobación del dueño se ejecutó `inventario.sql` en el Supabase real. Comprobado allí:
    el único administrador que hay (el dueño) lo ve; una cuenta cualquiera y alguien sin sesión, no.
  - Las pantallas se probaron de principio a fin contra una copia local de la base, con PostgREST
    (lo mismo que usa Supabase): agregar, editar, sumar, cambiar el tamaño y borrar. Un cliente no
    pudo abrirlo.
  - Sin probar: guardar en la base real con la sesión del dueño, porque no había una abierta.
- El dueño no encontraba "Mi obra": estaba en letra pequeña en la franja azul de arriba. Ahora
  es un botón dorado en el encabezado, a la vista también en el teléfono sin abrir el menú. El
  menú se pliega en pantallas de hasta 1180 px para que quepa. Revisado en Chromium, en seis
  páginas, en español e inglés, de 320 a 1440 px.
- A pedido del dueño, desde "Administradores" en su portal puede dar y quitar acceso a otros
  administradores. El portal crea un enlace que el dueño envía; la otra persona elige con él
  su propia contraseña. Solo el dueño puede hacerlo, y nadie puede quitarlo a él.
  - Probado: pruebas automáticas, permisos en un PostgreSQL temporal y las pantallas en tamaño
    de teléfono con respuestas simuladas.
  - En Supabase se ejecutó `administradores.sql`; la cuenta del dueño quedó marcada como tal.
  - Probado en la vista previa con el Supabase real y un administrador inventado, ya borrado:
    creó su contraseña con el enlace, entró y vio las obras. No pudo agregar administradores ni
    quitar al dueño. El enlace no sirvió dos veces. Al quitarle el acceso dejó de entrar.
- Se construyó la plataforma para clientes en "Mi obra" (`portal.html`), a pedido del
  dueño: avances con porcentaje, fotos, videos, estimados, pagos, balance y sugerencias
  con respuesta. El equipo usa la misma página para cargar la información y dar acceso.
  El balance es la suma de los estimados aprobados menos los pagos. No cobra en línea.
  Reemplaza las pantallas simuladas de cliente, invitado, equipo y administración de
  `demo.html`.
- El dueño crea el perfil de cada cliente desde su portal de administrador. Pidió también
  perfiles para empleados: el rol existe en la base de datos, sin permisos. Pendiente:
  que decida qué pueden ver y construirlos.
- El cliente entra con su número de factura y los últimos 4 números de su teléfono (lo
  pidió el dueño). El equipo entra con correo y contraseña. La base de datos bloquea la
  entrada tras varios intentos fallidos.
- En Supabase se crearon las tablas, las reglas y el depósito privado de fotos, y se apagó
  el registro libre. Comprobado con una consulta: todas las tablas tienen reglas y sin
  sesión no se puede leer nada.
- El dueño creó su cuenta en Supabase, que quedó como administradora, y guardó la clave en
  Netlify (`FIXRIGHT_SUPABASE_SECRET_KEY`, en producción y vistas previas).
  - Probado en una copia local con la obra de ejemplo: vista del cliente en tamaño de
    teléfono, en español e inglés, y vista del equipo en computadora, en español. Las reglas
    de acceso se probaron en un PostgreSQL temporal: cada cliente vio solo su obra y no
    pudo cambiar pagos, estimados ni avances.
  - Probado en la vista previa de Netlify con el Supabase real, la sesión del dueño y clientes
    inventados: crear un cliente, un estimado y un pago; subir una foto y un video de 20 MB;
    responder una sugerencia. Cada cliente vio solo su obra y sus archivos, y no pudo cambiar
    montos. Cinco intentos fallidos bloquearon la entrada, y "Desbloquear" la abrió. Al quitar
    el acceso, la sesión abierta dejó de ver la obra.
  - Sin probar: subir desde un teléfono, un PDF de estimado y videos de cámara de iPhone.
- Al dueño no le salieron las sugerencias de dirección en el formulario. Causa: la búsqueda
  de autocompletar de Geoapify a veces tarda o responde vacío aunque tenga la dirección; se
  repitió el fallo en la página real con la misma dirección. Ahora se consultan a la vez
  esa búsqueda y la normal de Geoapify, y solo en el área metropolitana de Atlanta. Cada
  búsqueda gasta dos o tres créditos de los 3,000 gratis al día.
- Las sugerencias también salen en el chat cuando pregunta la dirección. El formulario avisa
  mientras busca y cuando no encuentra nada, y pide al navegador que no ponga su propia lista
  encima. Probado en una copia local con respuestas simuladas, en español e inglés, y en la
  vista previa de Netlify con el servicio real: la dirección que fallaba salió en 12 de 12
  intentos, en el formulario y en el chat. Pendiente: con muy pocas letras de la calle
  todavía puede no salir nada.

### 23 de diciembre de 2026

- Al escribir la dirección del proyecto en el formulario de visitas y estimados salen
  hasta cinco direcciones de Georgia; al elegir una se llenan calle, ciudad, estado y ZIP
  (lo pidió el dueño). Si el servicio no conoce el número de la casa, se conserva el que
  escribió el cliente y el ZIP queda vacío para que lo ponga. Usa Geoapify desde
  `netlify/functions/fixright-address.mjs`, con la clave solo en Netlify; Geoapify recibe
  únicamente el texto de la dirección. Su plan gratis permite 3,000 búsquedas al día, sin
  tarjeta, y exige mostrar su enlace. Probado en una copia local con respuestas simuladas,
  en español (tamaño de teléfono) e inglés (computadora). En la
  vista previa de Netlify, con el servicio real, se probaron 20 direcciones de Atlanta y sus
  alrededores: todas aparecieron con su número y ZIP. El dueño creó la cuenta de Geoapify (proyecto "FixRight Website") y puso
  la clave en Netlify, como secreta.
- El chat ya confirma que FixRight remodela sótanos, pinta y pone papel tapiz (lo
  pidió el dueño). Antes decía que el equipo tenía que confirmar los sótanos. Las
  solicitudes del chat llegan con el servicio "Basement" o "Wallpaper".
  Probado en la página real, en español e inglés.
- La página de servicios muestra los sótanos, con la foto "después" de un trabajo
  propio, y el papel tapiz junto a la pintura, porque aún no hay foto de papel tapiz.
  El formulario tiene las opciones "Remodelación de sótano" e "Instalación de papel
  tapiz". Probado en una copia local, en español e inglés, sin enviar solicitudes.
- En Retell está listo el borrador V4 de Luna, creado desde V3, con los mismos
  servicios. Probado solo por chat en Retell. Pendiente: publicarlo y ponerlo en el
  número cuando terminen las llamadas de prueba de las transferencias.

### 22 de diciembre de 2026

- El formulario "Trabaja con nosotros" ahora envía la solicitud. Antes solo preparaba
  un mensaje de texto que la persona tenía que mandar. Las fotos se reducen en el
  teléfono para no pasar el límite de 8 MB de Netlify, y el correo lleva en el asunto
  el nombre y el oficio. Probado en español e inglés en una copia local con respuestas
  simuladas: envío con cinco fotos, exceso de fotos y error de conexión. En la
  vista previa de Netlify se envió una solicitud de prueba con dos fotos y Netlify la
  recibió. Se creó en Netlify el aviso al mismo correo que recibe los estimados.
  El
  dueño confirmó el correo y una segunda prueba desde la vista previa llegó a la bandeja
  de entrada. Pendiente: borrar las dos pruebas.
- El icono de la pestaña ahora es la cara de Toby con su casco amarillo (lo eligió
  el dueño; la casa con el martillo se veía tenue). El título de la pestaña es solo
  "FixRight Home Renovations", sin "About", "Home" ni otros nombres delante. Los
  enlaces del icono llevan `?v=2` para que el navegador no muestre el anterior: si
  se cambia el icono, hay que subir ese número. Probado en pestañas claras y oscuras
  en una copia local.
- Los estimados también piden día y hora y entran en Google Calendar como
  "FixRight | Estimate", desde el formulario y el chat. Antes, "Solicitar un
  estimado" no pedía fecha y solo llegaba por correo. El formulario se probó en
  español e inglés con respuestas simuladas. En la página real, en español, agendó
  un estimado (12 de enero de 2027, 10 a. m.) y una visita (13 de enero, 11 a. m.).
  El chat agendó un estimado (9 de febrero de 2027, 10 a. m.). Los tres se vieron
  en el calendario.
- El chat fallaba a ratos porque la IA de OpenAI a veces tarda más de 15 segundos.
  Ahora, si no responde en 4 segundos, la página vuelve a preguntar a un modelo más
  liviano (`gpt-6-luna`, hasta dos veces) y usa la primera respuesta que llegue.
  Netlify corta a los 30 segundos, así que la espera total de la IA es de 22.
- El dueño pidió conservar las citas de prueba para revisarlas.
- El chat de la página ahora pide los datos y envía la solicitud él mismo
  ([PR 4](https://github.com/nando2338/fixright-website/pull/4)). Teléfono y correo
  no se envían a la IA; nombre y dirección sí. Publicado y probado en la página
  real en español: llegó una sola solicitud a Netlify aunque se confirmó dos veces.
- Se encendieron las citas de la página
  ([PR 6](https://github.com/nando2338/fixright-website/pull/6),
  [PR 7](https://github.com/nando2338/fixright-website/pull/7)). Probado en la página real:
  - El formulario (en inglés) agendó una cita de prueba el 16 de marzo de 2027, 10 a. m.
  - El chat (en inglés) rechazó esa hora por ocupada y agendó a las 2 p. m. del mismo día.
  - Las dos se vieron en rojo en "FixRight – Visitas y estimados".
  - Pendiente: borrar las citas de prueba cuando el dueño termine de revisarlas.
- Se creó el acceso de Google para la página: proyecto "FixRight Calendario Web" en
  Google Cloud y una cuenta de servicio con permiso para cambiar eventos solo en
  "FixRight – Visitas y estimados". El dueño puso la clave en Netlify y aprobó
  activar las citas. Comprobado: la página lee los horarios libres y ocupados.
- La página ya no necesita la variable `FIXRIGHT_BOOKING_DIGEST_SECRET`: ese dato
  se obtiene de la clave de Google.
- Se programó la conexión del chat y del formulario con Google Calendar. Ya no
  necesita Supabase: el calendario es el registro y Netlify Blobs evita que dos
  solicitudes de la página tomen el mismo horario. Probado solo con datos simulados.
- Se probó el agendado, sin cambiar la página ni la configuración de Luna:
  - La función de agendar de Retell creó un evento de prueba (27 de diciembre, 8 p. m.).
  - Luna V0, por chat, creó una cita de prueba (5 de enero de 2027, 10 a. m.) y
    se vio en "FixRight – Visitas y estimados". El borrador V2 se negó a agendar.
  - En las cinco llamadas revisadas de ese día nadie pidió una visita con fecha.
  - Pendiente: borrar los dos eventos de prueba y probar con una llamada.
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
