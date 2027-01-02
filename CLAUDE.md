# Maderas Pachalito — notas para Claude

Sitio web de una maderera en Hurlingham (Argentina). El dueño no es programador: hablale en
español rioplatense (vos), simple y sin términos técnicos. Prefiere respuestas cortas y concretas.
Cuidá su uso: pedí lo justo, juntá cambios y no publiques en Netlify sin que lo pida.

## Cómo es el sitio
- HTML, CSS y JavaScript puros, sin build ni frameworks. Cada página es un `.html`.
  Páginas: index, productos (catálogo + pedido), servicios, calculadora (techos), contacto,
  admin (panel del dueño), dibujo (lista de cortes que llega por WhatsApp).
- Productos y precios vienen de Supabase (tabla `productos`, vista pública `catalogo`).
  Se administran desde `admin.html` / `admin.js` (solo la cuenta del dueño puede editar).
- La sesión de Administración vence a las 12 horas de entrar (`MAX_SESION` en `admin.js`), y se anula en Supabase.
- Administración: solo entra la cuenta del dueño. Se sacó "crear cuenta" (dic. 2026, lo pidió; más adelante se
  verá si agrega usuarios). Esto es solo la pantalla: la protección real son los permisos de Supabase y tener
  apagado "Allow new users to sign up" (verificado el 30/12/2026). Al cambiar de dirección el sitio, agregar
  la nueva `…/admin.html` en Supabase → Authentication → URL Configuration, para que ande "Olvidé mi contraseña".
- El email del dueño NO va en el código ni en estas notas (el repo es privado, pero antes fue público). Quién administra lo decide solo la función
  `es_admin()` de Supabase; `admin.js` le pregunta al entrar. El 30/12/2026 el dueño pidió cambiar su mail de ingreso:
  usuario nuevo en Authentication → Users, agregarlo a `es_admin()`, probar y recién después sacar el viejo.
- Permisos de Supabase (revisados el 30/12/2026): `catalogo` es solo lectura para el público; `productos` y las fotos solo
  las modifica el dueño (reglas con `es_admin()`). OJO: Supabase da todos los permisos a lo que se crea nuevo en
  `public`. Si se vuelve a crear la vista `catalogo` o se agrega una tabla (ej. pedidos), después hay que hacer
  `revoke all ... from public, anon, authenticated` y dar solo lo necesario (en `catalogo`, solo `select`).
- `_headers`: protecciones que aplica Netlify (que nadie meta el sitio dentro de otra página). Tiene que ir en el zip.
- Contador de visitas (dic. 2026): solo lo ve el dueño, en Administración → Visitas. `contarVisita` en `comun.js` llama a la
  función `contar_visita` de Supabase, que suma en la tabla `visitas` (día, página, visitas, personas). El público no puede leer
  ni tocar la tabla. Sin cookies ni datos de quien visita. No cuenta robots, `localhost`, ni aparatos donde entró el dueño.
- Los datos de contacto y algunos valores se configuran en `config.js`.
- El pedido se guarda en el navegador del cliente y se manda por WhatsApp (`catalogo.js`,
  `comun.js`). No hay base de pedidos todavía.
- Al cambiar CSS o JS, subir la versión `?v=AAAAMMDDx` en todos los `.html`.
- El repositorio es PÚBLICO: nunca subir claves secretas ni datos privados.

## Diseño (nuevo desde el 1/1/2027)
- El dueño eligió la versión nueva y ya está en la raíz. La anterior completa quedó en la rama `version-anterior`: NO borrarla.
- `nuevo.css` se carga después de `estilos.css` y cambia el aspecto (Administración usa solo `estilos.css`). `dibujos.js`: techo, tablero,
  cantos de placas y maderas (SVG). `inicio.js`: arma el inicio con el catálogo. `calculo-techo.js`: calculadora. `lista-cortes.js`: página
  `dibujo.html`. Letras propias en `fonts/` (sin Google Fonts, menos Administración).
- Decidido por él: el inicio lleva el techo primero y después placas y tableros con mucho lugar; sin botón de placas al lado de
  "Calculá tu techo"; sin cartel de "Hoy abierto"; con "Cómo hacés tu pedido" en tres pasos.
- Seguridad: cada página (menos Administración) lleva una política de contenido (CSP) en un `<meta>`. No permite código adentro del HTML:
  nada de `<script>` con código, `onclick=`, `onerror=` ni links `javascript:`; va en un `.js` (fotos que fallan: `data-si-falla`).
  Si se usa un servicio nuevo (otro mapa, pagos), agregarlo a la CSP de las 6 páginas o queda bloqueado.
- Revisión de 18 puntos (31/12/2026): se hicieron cabeceras y sesión. Quedaron, sin urgencia: límite al contador de visitas y validación
  de precio y nombre en Supabase (con SQL). El repositorio es PRIVADO desde el 2/1/2027.
- Las fotos de Maderas, Machimbres, Chapas y Muebles no existen en Supabase (los artículos tienen el nombre, pero el archivo no está): por
  eso ahí van dibujos. Sin respuesta: si corta fenólico a medida (Servicios no lo nombra) y si vende melamina de 3 mm.

## Cómo probar desde el contenedor de Claude
- En el entorno "maderas-pachalito" sí hay acceso de LECTURA al catálogo de Supabase y a GitHub Pages (en otros, no).
- Servir el sitio con `python3 -m http.server 8765 -d <repo>` y probar con Playwright,
  simulando `/rest/v1/catalogo` con `page.route` (filas de ejemplo: un MDF por m² sin
  `largo_m` y su placa entera con `largo_m` y `ancho` para el corte máximo).
- Para ver un .xlsx: `soffice --headless --convert-to pdf` y `pdftoppm`, o leerlo con openpyxl.
- Mandar capturas al dueño (celular 390px y compu) cuando cambia algo visible.

## Cortes a medida (Placas y tableros vendidos por m²)
- `catalogo.js`: calculadora de cortes. Al poner ancho y largo se dibuja la pieza
  (`dibujo-corte.js`). El cliente toca puntas para redondearlas y bordes para "matar el filo"
  (se marcan con cruces).
- El LARGO se dibuja siempre horizontal porque va a favor de la veta (aunque sea más corto que el ancho).
  El campo dice "Largo · veta".
- Regla del taller: si una punta va redondeada y se mata el filo de un borde que la toca, se mata
  en los dos bordes de esa punta (`ajustar` en `dibujo-corte.js` lo hace solo y muestra un aviso).
  Con las 4 puntas redondeadas, matar un borde marca los 4 (confirmado por el dueño).
- Adicional por pieza: precio de cada punta y cada borde. Se toma de los artículos con código
  `ADIC-PUNTA` y `ADIC-FILO` (se cargan en Administración y no se muestran en el catálogo).
  Si no existen, se usan `precioPunta` / `precioFilo` de `config.js`; en 0 = "a consultar".
  El dueño ya los creó con precio (falta verlo funcionando en el sitio publicado; tienen
  que estar visibles, no ocultos, para que la vista `catalogo` los traiga).
- Piezas chicas: si una pieza tiene menos de `piezaChicaM2` (0,25 m²), el m² lleva
  un recargo en % (50, lo pidió el dueño). Se mira cada pieza por separado. El porcentaje es el "precio" del artículo `ADIC-CHICA`;
  el tamaño en m², el de `ADIC-CHICA-M2`. Si no existen, se usan `recargoPiezaChica` y `piezaChicaM2` de `config.js`.
  Administración → pestaña "Adicionales placas" (2/1/2027): ahí se cambian puntas, filos, porcentaje y tamaño (crea el artículo si falta);
  los `ADIC-` no salen en "Buscar y editar". La rama `version-anterior` no conoce los `ADIC-CHICA…`: si se vuelve a ella, los mostraría como productos.
  El cliente NO tiene que ver el recargo ni el porcentaje (2/1/2027): va sumado en el total, sin aclaración en la página ni en WhatsApp.
- Al calcular un corte, el resultado muestra solo el precio, sin los m² de la pieza (2/1/2027, pedido por él). En el pedido los m² siguen;
  en WhatsApp no van. Mensaje sin 📐 ni 🧮 (llegaban rotos), link más corto. La tarjeta que aparece arriba del mensaje
  la arma WhatsApp con el link y no se puede sacar (se probó sin `<title>` ni descripción y salió igual): el título y la descripción de
  `dibujo.html` son lo que se lee ahí. Publicado el 2/1/2027.
- Al pedir un corte de Tablero, el dibujo lleva de fondo la foto de la madera (`img/veta-pino.jpg` y `img/veta-eucalipto.jpg`, `VETAS` en
  `catalogo.js`; 2/1/2027, pedido por él, con fotos suyas de TP17 y TE30). MDF y las demás placas siguen lisas. Falta publicarlo.
- El mensaje de WhatsApp incluye un link a `dibujo.html#d=...` con TODOS los cortes del pedido
  codificados en el link (no se guardan en ninguna base). Esa página muestra la lista
  de cortes con dibujo y deja descargar Excel (.xlsx con columna "Dibujo" en caracteres,
  letra Consolas: `/ \` = punta redondeada, `×` = filo matado; usa `lib/xlsx-js-style.min.js`,
  que se carga solo al tocar el botón), CSV (`;` y coma decimal) o imprimir / guardar PDF.
  Códigos de posición: ARR, ABA, IZQ, DER (ej. ARR-IZQ = punta de arriba a la izquierda).
- En el pedido NO se pide nombre ni celular (2/1/2027, lo decidió él para no manejar datos personales). El número se ve en el chat de WhatsApp.
  La dirección tampoco: marca "Envío a domicilio" y se le pregunta por WhatsApp. El link del dibujo lleva solo la fecha (`&f=`); `dibujo.html` sigue leyendo `&n=` y `&t=` de links viejos.
  El archivo se descarga como `cortes-pachalito-<fecha>.xlsx`.
- La página no puede saber el número real de quien escribe por WhatsApp (solo con la API
  de WhatsApp Business; ver "Ideas").

## Aviso de la calculadora de techos
- Texto aprobado por el dueño, arriba de "Agregar todo al pedido" (sin casilla, no la quiso). El mismo aviso sale en
  el WhatsApp solo si hay artículos de la calculadora (`avisoCalculadora` en `catalogo.js`), y avisa si el cliente
  cambió cantidades o quitó artículos. También va en "Copiar lista" (texto: `AVISO_CALCULO` en `comun.js`; campos `techo` y `techoN` de cada artículo del pedido).

- Texto cambiado el 2/1/2027 por pedido de él: cálculo aproximado, a verificar con quien lo arma. Se sacó "no se aceptan cambios ni devoluciones".

- Precios (2/1/2027, pedido por él): aviso de que pueden cambiar y se confirman por WhatsApp (`AVISO_PRECIOS` en `catalogo.js`), debajo de las listas
  de precios y en el pedido. El mensaje de WhatsApp dice la fecha de los precios, "a confirmar".

## Secciones (campo `producto`) y datos de productos
- Los datos están en Supabase: el dueño corre en SQL Editor los textos que le pasamos (update ...
  returning ..., para que vea qué cambió). Desde el contenedor no se puede leer ni cambiar Supabase.
- El filtro "Madera" usa `material`, "Terminación" `variante`, además `espesor` y `ancho` (con
  `*_orden`). Un artículo con un campo vacío aparece en TODAS las opciones de ese filtro.
- Espesor y ancho se muestran como filtro hasta 16 valores; material y variante hasta 8.
- Cambios hechos por el dueño en Supabase (dic. 2026):
  - Cenefa: K1X4…K1X15, nombre "Tabla kiri cepillada 1\" x N\"" (antes en Tablón).
  - Saligna: todo lo que dice saligna menos listones, más lo que era Buña y Cuñas (secciones borradas).
  - `TAMBIEN_EN` en `catalogo.js`: los listones saligna se ven en Listón y también en Saligna.
  - Saligna → subcategoría "Complementos de Obra" (dic. 2026, pedida por el dueño): buñas, cuñas y chanfles
    de Maderas se ven solo ahí (y en el buscador). Lo hace `acomodar` en `catalogo.js` por el nombre o la
    sección; en Supabase no se cambió nada. `PADRE` dice de qué sección cuelga cada subcategoría.
    El acceso va al FINAL de la página de Saligna (el dueño no lo quiere arriba). En Saligna y
    Complementos se muestra primero "Bruto" (`BRUTO_PRIMERO`); en el resto, primero "Cepillado".
  - Tirante pasó a Viga; se borró "Tirante " del comienzo del nombre (quedan "Pino Elliotti cepillado…").
  - Bulín (código BUL) pasó a Listón, con material "Bulín" (botón propio en el filtro Madera).
  - "Espumafoam" → "Espuma aluminizada" en nombre/producto/material/variante.
- Ocultar productos: tarda hasta 5 minutos en una pestaña ya abierta (caché del catálogo); en
  pestaña nueva se ve al instante.

## Fotos
- Fotos de categorías: `img/cat-<categoria>.jpg` (1200 × 900, fondo blanco, entera sin recorte).
  Se ven en el inicio y en la lista de categorías de Productos. Ya están: molduras, placas y tableros,
  clavos y fijaciones, herrajes y soportes.
- Decks, Aislantes y Protectores no tienen archivo `cat-`: en el inicio y en la lista de categorías muestran
  un mosaico de hasta 4 fotos de sus productos (`CAT_CON_FOTOS_DE_PRODUCTOS` y `mosaico` en `comun.js`).
- Fotos de productos: en Supabase (Storage `productos`), desde Administración. Campo `foto` = foto del
  grupo (compartida), `imagen` = fotos propias (mandan sobre la del grupo). Desde el 2/1/2027 puede haber hasta 6 propias, con los
  nombres separados por "|" (`P.listaFotos`); la primera es la principal. Una versión del sitio anterior a esa fecha no lo entiende.
- En Administración → Editar y fotos → "Usar la foto del grupo en otros artículos": por comienzo de
  código (ej. E2X4) o palabra del nombre (ej. DASSUR), muestra la lista y aplica.
- En la lista de secciones de Aislantes, Molduras, Herrajes, Placas, Decks, Protectores y Clavos (no en
  Maderas, Machimbres, Chapas ni Muebles) se ve la foto de los productos de cada una (`FOTO_EN_LISTA` en
  `catalogo.js`; para sumar otra categoría, agregarla ahí).
- Tornillos: si no tienen foto (o no carga), usan `img/tornillo.jpg` (código TOR… o "tornillo" en el
  nombre, menos los que dicen "mecha"). Falta saber los códigos de los punta mecha.

## Publicación
- Repositorio: GitHub `pachalito/maderas-pachalito`, rama `main`. Guardar (commit + push)
  cada cambio terminado; el dueño pregunta seguido si "quedó guardado".
- Se publica en Netlify. El dueño tiene pocos créditos ahí: juntar varios cambios y
  publicar una sola vez. Se le pasa un zip del sitio (sin `.git`) para arrastrar en
  app.netlify.com/drop. No conectar Netlify a GitHub con publicación automática mientras
  haya muchos cambios, porque cada publicación gasta créditos.
- GitHub Pages ya no funciona (repo privado). Para que revise sin gastar créditos de Netlify: mandarle capturas antes de armar el zip.
  Antes se usaba https://pachalito.github.io/maderas-pachalito/
  (ya está activo; tarda unos 10 minutos en actualizarse después de cada cambio).
- Si cambia la dirección del sitio, los links de dibujos ya enviados por WhatsApp dejan de abrir:
  conviene fijar la dirección definitiva antes de recibir pedidos reales.

## Pendientes (actualizado el 31/12/2026)
- PUBLICACIÓN (1/1/2027): eligió Netlify, por ahora, y la versión nueva. Dominio: pachalito.com.ar (nic.ar). Sitio en Netlify:
  `web-pachalito` (web-pachalito.netlify.app), ya subido, con Netlify DNS (dns1 a dns4.p01.nsone.net) cargado en nic.ar el 1/1/2027. Se le
  armó el zip y se le pasaron los pasos: subir a Netlify, dominio con Netlify DNS, delegar, y agregar la dirección en Supabase
  (Authentication → URL Configuration: Site URL y `https://DOMINIO/admin.html`). Supabase ya lo cargó él.
  Comprobado el 2/1/2027: https://pachalito.com.ar abre, con certificado y cabeceras. El zip con "Adicionales placas" ya está
  subido y él ya guardó valores desde ahí. Se publica arrastrando el zip en Deploys de `web-pachalito` (una vez creó otro sitio sin querer).
  Para actualizar: preguntarle si sigue en Netlify; arrastrar el zip nuevo en Deploys de ESE sitio ("drop" crea otro).
  El zip lleva todo menos `.git`, `.gitignore`, `CLAUDE.md` e `img/LEEME.txt`. Incluir `_headers`.
  Si se muda a Hostinger: hacer un `.htaccess` equivalente a `_headers` y subir todo a `public_html`.
- Mail con su dominio: se le recomendó Zoho Mail gratis. Con Netlify DNS, los registros del mail (MX) se cargan en Netlify.
- Mail de ingreso a Administración: se le pasaron los pasos para cambiarlo y dijo "listo"; confirmar que sacó el viejo de
  `es_admin()` y que borró ese usuario.
- Verificación en dos pasos: la hizo en el mail; faltaba confirmar Supabase, GitHub y Netlify.
- Contador de visitas: activado en Supabase y comprobado que el público no puede leerlo. Falta que él vea que suma.
- Límite de pieza chica: lo maneja él desde Administración (arranca en 0,25 m² = 50 × 50 cm).
- Preguntado y sin respuesta: si los listones y las demás maderas también muestran Bruto primero.
- Secciones sin foto de producto: Diluyente, Penta, Soporte aire acondicionado, Soporte de columna, Fenólico, Melamina, Tablero.
- Faltan la foto de portada y las de Maderas, Machimbres, Chapas y perfiles y Muebles (`img/`, ver `img/LEEME.txt`).
  Estas cuatro se podrían armar con fotos de productos, como Aislantes (se le ofreció).
- Hecho el 30/12/2026: revisión de seguridad y pedido de prueba con datos reales (precio de punta, lista de cortes, Excel), bien.

## Ideas conversadas y no hechas
- Vista previa al compartir por WhatsApp (Open Graph) y datos de negocio local para Google.
- Pagos con Mercado Pago. Recomendación dada, en dos pasos:
  1. Pestaña "Pedidos" en Administración (pedidos guardados en Supabase). El cliente transfiere,
     el dueño confirma a mano con un botón "Confirmar pago" y el pedido pasa a producción.
     Sin comisión y sin guardar ninguna clave de Mercado Pago (lo más seguro).
  2. Más adelante, link de pago de Mercado Pago con confirmación automática: una función de
     Supabase (Edge Function) recibe el aviso, verifica el pago con la API de Mercado Pago,
     controla el monto (recalculado en el servidor) y cambia el estado. La clave (access token)
     va solo en los secretos de Supabase, nunca en el sitio ni en GitHub. Esa clave permite ver
     cobros, crear links y hacer devoluciones (no se puede limitar); sugerido usar una cuenta
     de Mercado Pago aparte para la tienda y verificación en dos pasos en todas las cuentas.
     Probar primero con credenciales de prueba. No hace falta n8n ni usar Netlify Functions.
  Falta que el dueño diga cómo tiene que llegar el pedido "a producción" (a quién y por dónde).
- API de WhatsApp Business (Meta) para recibir el número real del cliente y cargar el pedido solo.
  El dueño usa la app WhatsApp Business sin automatizaciones; se le sugirieron etiquetas
  (Pedido nuevo, Esperando pago, Pagado, En producción, Listo para retirar), respuestas rápidas
  (/alias, /recibido, /listo) y mensajes de bienvenida y ausencia. Se ofreció escribirle esos
  textos con sus horarios y datos.
