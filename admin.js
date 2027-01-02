// Maderas Pachalito — página de administración
(function () {
  var C = window.CONFIG, P = window.PACHALITO, esc = P.esc, pesos = P.pesos;
  var SES = 'pachalito-admin', BUCKET = 'productos';
  var CATEGORIAS = ['Maderas', 'Machimbres', 'Molduras', 'Placas y tableros', 'Chapas y perfiles', 'Decks y revestimientos', 'Aislantes', 'Protectores y barnices', 'Clavos y fijaciones', 'Herrajes y soportes', 'Muebles'];
  var UNIDADES = ['unidad', 'metro', 'm²', 'kg', 'rollo', 'placa'];
  var datos = [], porCodigo = {}, abierto = null, listaRevisada = null;
  var $ = function (id) { return document.getElementById(id); };

  // ================= Sesión =================
  function sesion() { try { return JSON.parse(localStorage.getItem(SES)); } catch (e) { return null; } }
  // La sesión dura como máximo 12 horas desde que se entró con la contraseña (después hay que volver a entrar)
  var MAX_SESION = 12 * 60 * 60 * 1000;
  function guardarSesion(d, inicio) {
    var s = { access_token: d.access_token, refresh_token: d.refresh_token, expira: Date.now() + (d.expires_in || 3600) * 1000, inicio: inicio || Date.now() };
    try { localStorage.setItem(SES, JSON.stringify(s)); } catch (e) {}
    return s;
  }
  function borrarSesion() { try { localStorage.removeItem(SES); } catch (e) {} }

  function auth(tipo, cuerpo) {
    return fetch(C.supabaseUrl + '/auth/v1/token?grant_type=' + tipo, {
      method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo)
    }).then(function (r) { return r.json().then(function (j) { if (!r.ok) throw j; return j; }); });
  }
  // Avisa a Supabase que esta sesión terminó, para que no se pueda volver a usar
  function anularSesion(s, alcance) {
    if (!s) return;
    var t = s.expira - Date.now() > 10000 ? Promise.resolve(s.access_token) : auth('refresh_token', { refresh_token: s.refresh_token }).then(function (d) { return d.access_token; });
    t.then(function (x) { return fetch(C.supabaseUrl + '/auth/v1/logout?scope=' + (alcance || 'local'), { method: 'POST', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + x } }); }).catch(function () {});
  }
  function vencida(s) { return !!s && !(Date.now() - s.inicio < MAX_SESION); }
  // Si pasaron las 12 horas, cierra la sesión y pide entrar de nuevo
  function cerrarSiVencio() {
    var s = sesion();
    if (!vencida(s)) return false;
    borrarSesion(); anularSesion(s); datos = []; porCodigo = {}; abierto = null; $('lista-admin').innerHTML = '';
    mostrar('login'); msg('msg-login', 'info', 'Por seguridad, la sesión se cierra a las 12 horas. Volvé a entrar.');
    return true;
  }
  function token() {
    if (cerrarSiVencio()) return Promise.reject({ sinSesion: true });
    var s = sesion();
    if (!s) return Promise.reject({ sinSesion: true });
    if (s.expira - Date.now() > 60000) return Promise.resolve(s.access_token);
    return auth('refresh_token', { refresh_token: s.refresh_token }).then(function (d) { return guardarSesion(d, s.inicio).access_token; })
      .catch(function () { borrarSesion(); mostrar('login'); throw { sinSesion: true }; });
  }

  // ================= Supabase =================
  function rest(metodo, ruta, cuerpo, prefer) {
    return token().then(function (t) {
      var h = { apikey: C.supabaseKey, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' };
      if (prefer) h.Prefer = prefer;
      return fetch(C.supabaseUrl + '/rest/v1/' + ruta, { method: metodo, headers: h, body: cuerpo ? JSON.stringify(cuerpo) : undefined });
    }).then(function (r) {
      return r.text().then(function (x) {
        var j = x ? JSON.parse(x) : null;
        if (!r.ok) throw { status: r.status, detalle: j };
        return j;
      });
    });
  }
  function filtroCodigo(c) { return 'codigo=eq.' + encodeURIComponent(c); }
  function cambiar(codigo, campos) {
    return rest('PATCH', 'productos?' + filtroCodigo(codigo), campos, 'return=representation').then(function (filas) {
      if (!filas || !filas.length) throw { sinPermiso: true };
      var r = porCodigo[codigo]; Object.assign(r, filas[0]); r._t = null;
      limpiarCacheCatalogo();
      return r;
    });
  }
  function subirFoto(nombre, blob) {
    return token().then(function (t) {
      return fetch(C.supabaseUrl + '/storage/v1/object/' + BUCKET + '/' + encodeURIComponent(nombre) + '.jpg', {
        method: 'POST', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + t, 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'Cache-Control': 'max-age=31536000' }, body: blob
      });
    }).then(function (r) { if (!r.ok) return r.text().then(function (x) { throw { status: r.status, detalle: x }; }); });
  }
  // Borra el archivo, salvo que otro artículo lo siga usando
  function borrarFoto(nombre) {
    if (datos.some(function (r) { return r.foto === nombre || P.listaFotos(r.imagen).indexOf(nombre) >= 0; })) return Promise.resolve();
    if (!nombre || /^https?:/.test(nombre)) return Promise.resolve();
    return token().then(function (t) {
      return fetch(C.supabaseUrl + '/storage/v1/object/' + BUCKET + '/' + encodeURIComponent(nombre) + '.jpg', { method: 'DELETE', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + t } });
    }).catch(function () {});
  }
  function fotoUrl(nombre) {
    nombre = P.listaFotos(nombre)[0];
    if (!nombre) return '';
    if (/^https?:/.test(nombre)) return nombre;
    return C.supabaseUrl + '/storage/v1/object/public/' + BUCKET + '/' + encodeURIComponent(nombre) + '.jpg';
  }
  function limpiarCacheCatalogo() { try { sessionStorage.removeItem('pachalito-catalogo-v3'); } catch (e) {} }

  function cargarTodo() {
    var todo = [];
    function pagina(desde) {
      return rest('GET', 'productos?select=*&order=codigo.asc&limit=1000&offset=' + desde).then(function (d) {
        todo = todo.concat(d);
        return d.length < 1000 ? todo : pagina(desde + d.length);
      });
    }
    return pagina(0);
  }

  // ================= Utilidades =================
  function norm(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/["”“]/g, '').replace(/\s+/g, ' ').trim(); }
  function slug(s) { return norm(s).replace(/\//g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function unicos(a) { return a.filter(function (v, i) { return v != null && v !== '' && a.indexOf(v) === i; }).sort(function (x, y) { return String(x).localeCompare(String(y), 'es', { numeric: true }); }); }
  // "7.950", "$ 7.950,50", "7950.5" -> número
  function leerPrecio(txt) {
    var s = String(txt == null ? '' : txt).replace(/[$\s]/g, '');
    if (!s) return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    var n = +s;
    return isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : NaN;
  }
  // '1 1/2"' -> 1.5 ; '18 mm' -> 18 ; 'Cal. 25' -> 25
  function orden(m) {
    if (!m) return null;
    var s = String(m).replace(/["”]/g, '').replace(',', '.'), t = 0, ok = false;
    var mm = s.match(/(\d+(?:\.\d+)?)\s*(mm|cm|m)\b/); if (mm) return +mm[1];
    var cal = s.match(/cal\.?\s*(\d+)/i); if (cal) return +cal[1];
    s.split(/\s+/).forEach(function (p) {
      if (/^\d+\/\d+$/.test(p)) { var a = p.split('/'); t += a[0] / a[1]; ok = true; }
      else if (/^\d+(\.\d+)?$/.test(p)) { t += +p; ok = true; }
    });
    return ok ? Math.round(t * 10000) / 10000 : null;
  }
  function msg(cont, tipo, texto) { $(cont).innerHTML = texto ? '<div class="mensaje ' + tipo + '">' + texto + '</div>' : ''; }
  function textoError(e) {
    if (e && e.sinPermiso) return 'No se guardó: tu cuenta todavía no tiene permiso para modificar. Corré el archivo <b>4_permisos_admin.sql</b> en Supabase.';
    if (e && e.sinSesion) return 'Se cerró la sesión. Volvé a entrar.';
    if (e && e.status === 409) return 'Ya existe un producto con ese código.';
    if (e && e.status === 413) return 'La foto es demasiado pesada.';
    return 'No se pudo guardar. Revisá la conexión y probá de nuevo.' + (e && e.status ? ' (error ' + e.status + ')' : '');
  }

  // Achica la foto antes de subirla (máx. 1200 px, liviana para el celular)
  function prepararFoto(archivo) {
    return new Promise(function (ok, mal) {
      var img = new Image(), url = URL.createObjectURL(archivo);
      img.onload = function () {
        var max = 1200, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) { b ? ok(b) : mal(new Error('foto')); }, 'image/jpeg', 0.82);
      };
      img.onerror = function () { URL.revokeObjectURL(url); mal(new Error('No se pudo leer la foto')); };
      img.src = url;
    });
  }

  // ================= Vistas =================
  function mostrar(v) {
    $('vista-cargando').hidden = v !== 'cargando';
    $('vista-login').hidden = v !== 'login';
    $('vista-clave').hidden = v !== 'clave';
    $('vista-panel').hidden = v !== 'panel';
    $('salir').hidden = v !== 'panel';
  }

  function resumen() {
    var sin = datos.filter(function (r) { return r.precio == null; }).length;
    var ocultos = datos.filter(function (r) { return !r.activo; }).length;
    var consultar = datos.filter(function (r) { return r.mostrar_precio === false; }).length;
    $('resumen').textContent = datos.length + ' productos · ' + (datos.length - sin) + ' con precio · ' + sin + ' sin precio' + (consultar ? ' · ' + consultar + ' con precio a consultar' : '') + (ocultos ? ' · ' + ocultos + ' ocultos' : '');
  }

  // ---------- Adicionales de placas (puntas, filos y recargo por pieza chica) ----------
  // Son artículos con código ADIC-… que no se ven en el catálogo. En ADIC-CHICA el "precio" es un porcentaje y en ADIC-CHICA-M2, m².
  var ADIC = [
    { id: 'adic-punta', codigo: 'ADIC-PUNTA', nombre: 'Adicional punta redondeada', titulo: 'Punta redondeada', base: C.precioPunta },
    { id: 'adic-filo', codigo: 'ADIC-FILO', nombre: 'Adicional matar filo (por borde)', titulo: 'Borde con filo matado', base: C.precioFilo },
    { id: 'adic-chica', codigo: 'ADIC-CHICA', nombre: 'Adicional pieza chica (en %)', titulo: 'Recargo por pieza chica', base: C.recargoPiezaChica, pct: true },
    { id: 'adic-chica-m2', codigo: 'ADIC-CHICA-M2', nombre: 'Tamaño de pieza chica (en m²)', titulo: 'Pieza chica: menos de', base: C.piezaChicaM2, m2: true }
  ];
  function esAdic(r) { return /^ADIC-/i.test(r.codigo); }
  function filaAdic(a) { return datos.filter(function (r) { return String(r.codigo).toUpperCase() === a.codigo; })[0]; }
  function textoAdic(a, v) { return a.pct ? P.numero(v) + '%' : a.m2 ? P.numero(v) + ' m²' : pesos(v); }
  function leerAdic(a) {
    var t = $(a.id).value;
    if (a.pct) t = t.replace('%', '');
    if (a.m2) t = t.replace(/m(²|t?s?2)?\s*$/i, '').replace('.', ','); // 0.25 y 0,25 son lo mismo
    return leerPrecio(t);
  }
  // Explica el tamaño con una pieza cuadrada, que es más fácil de imaginar que los m²
  function ayudaChica() {
    var v = leerAdic(ADIC[3]), lado = v > 0 ? Math.round(Math.sqrt(v) * 100) : 0;
    $('ayuda-chica').textContent = (lado ? P.numero(v) + ' m² es como una pieza de ' + lado + ' x ' + lado + ' cm: las más chicas que eso llevan el recargo. ' : '') +
      'El cliente no ve el recargo, aparece ya sumado en el precio. Para no cobrarlo, poné 0 en el porcentaje.';
  }
  function pintarAdicionales() {
    ADIC.forEach(function (a) {
      var r = filaAdic(a), v = r && r.precio != null ? r.precio : a.base;
      $(a.id).value = v || a.pct || a.m2 ? P.numero(v || 0) : '';
    });
    ayudaChica();
    msg('msg-adicionales', '', '');
  }
  function guardarAdicionales() {
    var cambios = [], error = '';
    ADIC.forEach(function (a) {
      var v = leerAdic(a), r = filaAdic(a);
      if (error) return;
      if (v == null) error = a.titulo + ': falta el número.' + (a.pct ? ' Si no querés cobrar recargo, poné 0.' : '');
      else if (isNaN(v)) error = a.titulo + ': no es un número válido.';
      else if (a.pct && v > 200) error = a.titulo + ': es un porcentaje, no puede pasar de 200.';
      else if (a.m2 && !(v > 0 && v <= 5)) error = a.titulo + ': van metros cuadrados, entre 0,01 y 5. Por ejemplo, 0,25 es una pieza de 50 x 50 cm.';
      else if (!r || r.precio !== v || !r.activo || r.mostrar_precio === false) cambios.push({ a: a, r: r, v: v });
    });
    if (error) { msg('msg-adicionales', 'error', error); return; }
    if (!cambios.length) { msg('msg-adicionales', 'info', 'No cambiaste nada.'); return; }
    var b = $('guardar-adicionales'); b.disabled = true; msg('msg-adicionales', 'info', 'Guardando…');
    cambios.reduce(function (antes, c) {
      return antes.then(function () {
        // Tienen que estar visibles para que la página los pueda leer
        if (c.r) return cambiar(c.r.codigo, { precio: c.v, activo: true, mostrar_precio: true });
        return rest('POST', 'productos', { codigo: c.a.codigo, nombre: c.a.nombre, categoria: 'Placas y tableros', unidad: 'unidad', precio: c.v, activo: true, mostrar_precio: true }, 'return=representation').then(function (filas) {
          if (!filas || !filas.length) throw { sinPermiso: true };
          datos.push(filas[0]); porCodigo[filas[0].codigo] = filas[0]; limpiarCacheCatalogo();
        });
      });
    }, Promise.resolve()).then(function () {
      pintarAdicionales(); resumen();
      msg('msg-adicionales', 'ok', '✓ Guardado: ' + cambios.map(function (c) { return c.a.titulo + ' ' + textoAdic(c.a, c.v); }).join(' · ') + '. Ya se usa en la página.');
    }).catch(function (e) { msg('msg-adicionales', 'error', textoError(e)); }).then(function () { b.disabled = false; });
  }

  function filasFiltradas() {
    var q = norm($('buscar-admin').value).split(' ').filter(Boolean);
    var cat = $('filtro-cat').value, sp = $('filtro-sinprecio').checked, oc = $('filtro-oculto').checked, cc = $('filtro-consultar').checked;
    return datos.filter(function (r) {
      if (esAdic(r)) return false; // van en su pestaña
      if (cat && r.categoria !== cat) return false;
      if (sp && r.precio != null) return false;
      if (oc && r.activo) return false;
      if (cc && r.mostrar_precio !== false) return false;
      if (!q.length) return true;
      var t = r._t || (r._t = norm([r.codigo, r.nombre, r.categoria, r.producto, r.material, r.variante].join(' ')));
      return q.every(function (p) { return t.indexOf(p) >= 0; });
    });
  }

  function pintarLista() {
    var res = filasFiltradas(), max = 60;
    var hayFiltro = $('buscar-admin').value.trim() || $('filtro-cat').value || $('filtro-sinprecio').checked || $('filtro-oculto').checked || $('filtro-consultar').checked;
    if (!hayFiltro) { $('lista-admin').innerHTML = '<p class="ayuda" style="margin-top:14px">Escribí un código o nombre, o elegí una categoría.</p>'; return; }
    var h = '<p class="ayuda" style="margin-top:14px">' + res.length + (res.length === 1 ? ' producto' : ' productos') + (res.length > max ? ' · mostrando los primeros ' + max + ', escribí más para afinar' : '') + '</p>';
    res.slice(0, max).forEach(function (r) { h += filaAdmin(r); });
    if (/adic|punta redond|matar filo|pieza chica/.test(norm($('buscar-admin').value))) h = '<p class="ayuda" style="margin-top:14px">Los precios de puntas, filos y piezas chicas están en la pestaña <b>Adicionales placas</b>.</p>' + h;
    $('lista-admin').innerHTML = h;
    if (abierto && porCodigo[abierto]) abrirEditor(abierto);
  }

  function filaAdmin(r) {
    var id = 'p-' + slug(r.codigo), foto = fotoUrl(r.imagen || r.foto);
    return '<div class="fila-admin" data-fila="' + esc(r.codigo) + '">' +
      (foto ? '<img class="mini" src="' + esc(foto) + '" alt="" loading="lazy" onerror="this.style.visibility=\'hidden\'">' : '<div class="mini" aria-hidden="true"></div>') +
      '<div class="info"><b>' + esc(r.nombre) + '</b><small>' + esc(r.codigo) + ' · ' + esc(r.categoria) + (r.unidad ? ' · por ' + esc(r.unidad) : '') + '</small></div>' +
      '<div class="controles">' +
      '<label class="oculto" for="' + id + '">Precio de ' + esc(r.nombre) + '</label>' +
      '<span class="precio-input">$<input id="' + id + '" inputmode="decimal" autocomplete="off" value="' + (r.precio == null ? '' : esc(P.numero(r.precio))) + '" placeholder="sin precio" data-precio="' + esc(r.codigo) + '"></span>' +
      '<label class="interruptor"><input type="checkbox" data-activo="' + esc(r.codigo) + '"' + (r.activo ? ' checked' : '') + '> Visible</label>' +
      '<label class="interruptor"><input type="checkbox" data-mostrar="' + esc(r.codigo) + '"' + (r.mostrar_precio !== false ? ' checked' : '') + '> Precio visible</label>' +
      '<button type="button" class="btn-chico" data-editar="' + esc(r.codigo) + '">Editar y fotos</button>' +
      '<span class="estado" data-estado="' + esc(r.codigo) + '" aria-live="polite"></span>' +
      '</div></div>';
  }
  function estado(codigo, tipo, texto) {
    var el = document.querySelector('[data-estado="' + CSS.escape(codigo) + '"]');
    if (el) { el.className = 'estado ' + tipo; el.textContent = texto; }
  }

  // ---------- Formulario (editar / nuevo) ----------
  function datalist(id, campo) {
    return '<datalist id="' + id + '">' + unicos(datos.map(function (r) { return r[campo]; })).map(function (v) { return '<option value="' + esc(v) + '">'; }).join('') + '</datalist>';
  }
  function formulario(r, nuevo) {
    r = r || {};
    var pre = nuevo ? 'n-' : 'e-';
    function campo(nombre, etiqueta, valor, extra) {
      return '<div class="campo' + (extra && extra.ancho ? ' ancho2' : '') + '"><label for="' + pre + nombre + '">' + etiqueta + '</label>' +
        '<input id="' + pre + nombre + '" name="' + nombre + '" value="' + esc(valor == null ? '' : valor) + '"' + (extra && extra.lista ? ' list="dl-' + nombre + '"' : '') + (extra && extra.attrs ? ' ' + extra.attrs : '') + '></div>';
    }
    var cats = CATEGORIAS.concat(unicos(datos.map(function (x) { return x.categoria; })).filter(function (c) { return CATEGORIAS.indexOf(c) < 0; }));
    var h = '<form class="grilla-form" data-form="' + (nuevo ? 'nuevo' : esc(r.codigo)) + '" novalidate>' +
      campo('codigo', 'Código', nuevo ? '' : r.codigo, { attrs: nuevo ? 'required autocomplete="off"' : 'readonly' }) +
      campo('precio', 'Precio ($)', r.precio == null ? '' : P.numero(r.precio), { attrs: 'inputmode="decimal" autocomplete="off" placeholder="Vacío = no se muestra"' }) +
      campo('nombre', 'Nombre que ve el cliente', r.nombre, { ancho: 1, attrs: 'required' }) +
      '<div class="campo"><label for="' + pre + 'categoria">Categoría (menú)</label><select id="' + pre + 'categoria" name="categoria">' +
      cats.map(function (c) { return '<option' + (c === r.categoria ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></div>' +
      campo('producto', 'Producto (submenú, ej: Cabio)', r.producto, { lista: 1 }) +
      campo('material', 'Madera o material', r.material, { lista: 1 }) +
      campo('variante', 'Terminación o tipo', r.variante, { lista: 1 }) +
      campo('espesor', 'Espesor (ej: 2")', r.espesor, { lista: 1 }) +
      campo('ancho', 'Ancho (ej: 4")', r.ancho, { lista: 1 }) +
      campo('largo_m', 'Largo en metros (vacío si se vende por metro)', r.largo_m == null ? '' : P.numero(r.largo_m), { attrs: 'inputmode="decimal"' }) +
      '<div class="campo"><label for="' + pre + 'unidad">Se vende por</label><select id="' + pre + 'unidad" name="unidad">' +
      UNIDADES.map(function (u) { return '<option' + (u === (r.unidad || 'unidad') ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select></div>' +
      campo('detalle', 'Detalle extra (opcional)', r.detalle, { ancho: 1 }) +
      '<label class="interruptor ancho2"><input type="checkbox" name="activo"' + (r.activo === false ? '' : ' checked') + '> Visible en la página</label>' +
      '<label class="interruptor ancho2"><input type="checkbox" name="mostrar_precio"' + (r.mostrar_precio === false ? '' : ' checked') + '> Mostrar el precio (si lo destildás, el cliente ve "Consultar precio")</label>' +
      datalist('dl-producto', 'producto') + datalist('dl-material', 'material') + datalist('dl-variante', 'variante') + datalist('dl-espesor', 'espesor') + datalist('dl-ancho', 'ancho') +
      '</form>';
    return h;
  }
  function leerFormulario(form) {
    var g = function (n) { var el = form.elements[n]; return el ? String(el.value).trim() : ''; };
    var precio = leerPrecio(g('precio')), largo = g('largo_m') ? +g('largo_m').replace(',', '.') : null;
    if (isNaN(precio)) throw 'El precio no es un número válido.';
    if (largo != null && !(largo > 0)) throw 'El largo no es un número válido.';
    if (!g('nombre')) throw 'Falta el nombre.';
    var nulo = function (v) { return v === '' ? null : v; };
    return {
      codigo: g('codigo'), nombre: g('nombre'), categoria: g('categoria'), producto: nulo(g('producto')), material: nulo(g('material')),
      variante: nulo(g('variante')), espesor: nulo(g('espesor')), ancho: nulo(g('ancho')), largo_m: largo, unidad: g('unidad'),
      precio: precio, detalle: nulo(g('detalle')), activo: form.elements.activo.checked, mostrar_precio: form.elements.mostrar_precio.checked,
      espesor_orden: orden(g('espesor')), ancho_orden: orden(g('ancho'))
    };
  }

  function abrirEditor(codigo) {
    document.querySelectorAll('.editor').forEach(function (e) { e.remove(); });
    abierto = codigo;
    var fila = document.querySelector('[data-fila="' + CSS.escape(codigo) + '"]'); if (!fila) return;
    var r = porCodigo[codigo];
    var grupo = r.foto ? datos.filter(function (x) { return x.foto === r.foto; }).length : 1;
    var propias = P.listaFotos(r.imagen);
    var ed = document.createElement('div'); ed.className = 'editor';
    ed.innerHTML = '<div><b>Fotos</b><div class="fotos-editor" style="margin-top:8px">' +
      '<div class="caja"><img src="' + esc(fotoUrl(r.foto)) + '" alt="Foto del grupo" onerror="this.style.visibility=\'hidden\'">' +
      '<p>Foto del grupo: se ve en ' + grupo + (grupo === 1 ? ' producto' : ' productos') + (grupo > 1 ? ' (todas las medidas de este producto)' : '') + '.</p>' +
      '<label class="btn-chico" style="display:inline-flex;align-items:center;justify-content:center">Cambiar foto del grupo<input type="file" accept="image/*" data-foto-grupo="' + esc(codigo) + '" class="oculto"></label></div>' +
      '<div class="caja propias"><div class="fotos-propias">' + propias.map(function (f, i) {
        return '<figure><img src="' + esc(fotoUrl(f)) + '" alt="Foto propia ' + (i + 1) + '" onerror="this.style.visibility=\'hidden\'">' +
          '<figcaption>' + (i ? '<button type="button" class="btn-chico" data-foto-primera="' + i + '" data-de="' + esc(codigo) + '">Poner primera</button>' : '<b>Principal</b>') +
          '<button type="button" class="btn-chico" data-foto-quitar="' + i + '" data-de="' + esc(codigo) + '">Quitar</button></figcaption></figure>';
      }).join('') + '</div>' +
      '<p>' + (propias.length ? 'Fotos propias de este producto (' + propias.length + ' de ' + MAX_FOTOS + '). Se ven en lugar de la del grupo; el cliente las pasa al tocar la primera.' : 'Opcional: fotos solo para este producto, por ejemplo una de frente, una del espesor y otra de costado. Hasta ' + MAX_FOTOS + '.') + '</p>' +
      (propias.length < MAX_FOTOS ? '<label class="btn-chico" style="display:inline-flex;align-items:center;justify-content:center;align-self:flex-start">Agregar fotos<input type="file" accept="image/*" multiple data-foto-propia="' + esc(codigo) + '" class="oculto"></label>' : '') + '</div>' +
      '</div>' +
      '<div class="caja-compartir"><b>Usar la foto de este artículo en otros</b>' +
      (r.foto || r.imagen ? '<p class="ayuda" style="margin:4px 0 8px">Escribí el comienzo del código (ej. <b>E2X4</b>) o una palabra del nombre (ej. <b>DASSUR</b>). Antes de aplicar te muestra a qué artículos les va a poner esta foto.</p>' +
        '<div class="campo" style="margin-top:0"><input type="text" data-compartir="' + esc(codigo) + '" placeholder="Código o palabra" autocomplete="off" aria-label="Código o palabra"></div>' +
        '<div data-compartir-lista></div>' +
        '<button type="button" class="btn-chico" data-compartir-ok="' + esc(codigo) + '" hidden>Usar esta foto</button>'
      : '<p class="ayuda" style="margin:4px 0 0">Primero subile una foto a este artículo (botón de arriba) y después la podés usar en otros artículos.</p>') +
      '</div></div>' + '<b>Datos del producto</b>' + formulario(r, false) +
      '<div class="acciones-editor"><div style="display:flex;gap:10px;flex-wrap:wrap">' +
      '<button type="button" class="btn btn-principal" data-guardar="' + esc(codigo) + '">Guardar cambios</button>' +
      '<button type="button" class="btn btn-secundario" data-cerrar>Cerrar</button>' +
      '<button type="button" class="btn btn-secundario" data-duplicar="' + esc(codigo) + '">Duplicar</button></div>' +
      '<button type="button" class="btn btn-secundario btn-peligro" data-borrar="' + esc(codigo) + '">Eliminar producto</button></div>' +
      '<div data-msg-editor aria-live="polite"></div>';
    fila.appendChild(ed);
  }
  function msgEditor(tipo, texto) {
    var el = document.querySelector('.editor [data-msg-editor]');
    if (el) el.innerHTML = texto ? '<div class="mensaje ' + tipo + '">' + texto + '</div>' : '';
  }

  function pintarNuevo(base) {
    var r = base ? Object.assign({}, base, { codigo: '' }) : null;
    $('form-nuevo-cont').innerHTML = formulario(r, true) +
      '<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap"><button type="button" class="btn btn-principal" id="crear">Agregar producto</button></div>' +
      '<p class="ayuda">Las fotos se agregan después de crearlo, desde <b>Editar y fotos</b>.</p><div id="msg-nuevo" aria-live="polite"></div>';
  }

  // ---------- Lista masiva ----------
  function leerLista(texto) {
    var filas = [];
    texto.split(/\r?\n/).forEach(function (linea, i) {
      linea = linea.trim(); if (!linea) return;
      var partes = linea.indexOf('\t') >= 0 ? linea.split('\t') : linea.split(/[;]/);
      var codigo, precioTxt;
      if (partes.length >= 2) { codigo = partes[0].trim(); precioTxt = partes[partes.length - 1].trim(); }
      else { var m = linea.match(/^(.*\S)\s+(\$?\s*[\d.,]+)$/); if (m) { codigo = m[1].trim(); precioTxt = m[2]; } }
      var precio = leerPrecio(precioTxt);
      var r = codigo && (porCodigo[codigo] || porCodigo[codigo.toUpperCase()]);
      if (r && /^ADIC-CHICA/i.test(r.codigo)) r = null; // no son precios: se cambian en su pestaña
      filas.push({ linea: i + 1, texto: linea, codigo: r ? r.codigo : codigo, r: r, precio: precio });
    });
    return filas;
  }
  function revisarLista() {
    var filas = leerLista($('texto-lista').value);
    if (!filas.length) { msg('msg-lista', 'info', 'Pegá al menos una línea con código y precio.'); $('aplicar-lista').disabled = true; return; }
    var validas = filas.filter(function (f) { return f.r && f.precio != null && !isNaN(f.precio) && f.precio !== f.r.precio; });
    var iguales = filas.filter(function (f) { return f.r && f.precio === f.r.precio; });
    var malas = filas.filter(function (f) { return !f.r || f.precio == null || isNaN(f.precio); });
    var h = '<b>' + validas.length + '</b> precios para cambiar' + (iguales.length ? ' · ' + iguales.length + ' ya tienen ese precio' : '') + (malas.length ? ' · <b>' + malas.length + '</b> líneas con problemas' : '') + '.';
    if (validas.length) {
      h += '<div style="overflow-x:auto;margin-top:10px"><table style="width:100%;border-collapse:collapse;font-size:14px"><tr style="text-align:left"><th>Código</th><th>Producto</th><th style="text-align:right">Antes</th><th style="text-align:right">Ahora</th></tr>' +
        validas.slice(0, 200).map(function (f) {
          var antes = f.r.precio, cambio = antes ? (f.precio - antes) / antes : null, raro = cambio != null && Math.abs(cambio) > 0.5;
          return '<tr style="border-top:1px solid #E2D9CC"><td>' + esc(f.codigo) + '</td><td>' + esc(f.r.nombre) + '</td><td style="text-align:right">' + (antes == null ? '—' : pesos(antes)) + '</td><td style="text-align:right;' + (raro ? 'color:#A80008;font-weight:700' : '') + '">' + pesos(f.precio) + (cambio != null ? ' <small>(' + (cambio > 0 ? '+' : '') + Math.round(cambio * 100) + '%)</small>' : '') + '</td></tr>';
        }).join('') + '</table></div>' + (validas.length > 200 ? '<p class="ayuda">Y ' + (validas.length - 200) + ' más.</p>' : '') +
        (validas.some(function (f) { return f.r.precio && Math.abs(f.precio - f.r.precio) / f.r.precio > 0.5; }) ? '<p class="ayuda" style="color:#A80008">Los marcados en rojo cambian más de un 50%: revisá que no falte o sobre un cero.</p>' : '');
    }
    if (malas.length) h += '<p class="ayuda" style="margin-top:10px">No se van a cambiar:</p><ul class="ayuda">' + malas.slice(0, 30).map(function (f) { return '<li>Línea ' + f.linea + ': "' + esc(f.texto) + '" · ' + (!f.r ? 'no existe ese código' : 'el precio no es un número') + '</li>'; }).join('') + '</ul>';
    msg('msg-lista', validas.length ? 'info' : 'error', h);
    listaRevisada = validas;
    $('aplicar-lista').disabled = !validas.length;
  }
  function aplicarLista() {
    var pend = (listaRevisada || []).slice(), hechos = 0, errores = [], total = pend.length;
    if (!total) return;
    $('aplicar-lista').disabled = true; $('revisar-lista').disabled = true;
    function trabajador() {
      var f = pend.shift(); if (!f) return Promise.resolve();
      return cambiar(f.codigo, { precio: f.precio }).then(function () { hechos++; }, function (e) { errores.push(f.codigo + (e && e.sinPermiso ? ' (sin permiso)' : '')); })
        .then(function () { msg('msg-lista', 'info', 'Guardando… ' + (hechos + errores.length) + ' de ' + total); return trabajador(); });
    }
    Promise.all([trabajador(), trabajador(), trabajador(), trabajador(), trabajador(), trabajador()]).then(function () {
      $('revisar-lista').disabled = false; listaRevisada = null; resumen();
      if (errores.length) msg('msg-lista', 'error', 'Se guardaron ' + hechos + ' precios. No se pudieron guardar ' + errores.length + ': ' + esc(errores.slice(0, 20).join(', ')));
      else { msg('msg-lista', 'ok', '✓ Listo: se actualizaron ' + hechos + ' precios. Ya se ven en la página.'); $('texto-lista').value = ''; }
    });
  }

  // ---------- Visitas ----------
  var PAGINAS = { index: 'Inicio', productos: 'Productos y pedido', calculadora: 'Calculadora de techos', servicios: 'Servicios', contacto: 'Contacto' };
  var DIAS_VISITAS = 30;
  // Los últimos 30 días en hora argentina, del más viejo a hoy: '2026-12-30'
  function ultimosDias() {
    var hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    var base = new Date(hoy + 'T12:00:00Z'), l = [];
    for (var i = DIAS_VISITAS - 1; i >= 0; i--) l.push(new Date(base - i * 86400000).toISOString().slice(0, 10));
    return l;
  }
  function diaCorto(d) { return +d.slice(8) + '/' + +d.slice(5, 7); }
  function diaLargo(d) { return new Intl.DateTimeFormat('es-AR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(d + 'T12:00:00Z')) + ' ' + diaCorto(d); }
  function cuantas(n, uno, muchas) { return P.numero(n) + ' ' + (n === 1 ? uno : muchas); }
  function pintarVisitas() {
    var cont = $('visitas-cont'), dias = ultimosDias();
    cont.innerHTML = '<p class="ayuda">Cargando…</p>';
    rest('GET', 'visitas?select=dia,pagina,visitas,personas&dia=gte.' + dias[0]).then(function (filas) {
      var porDia = {}, porPag = {};
      dias.forEach(function (d) { porDia[d] = { p: 0, v: 0 }; });
      filas.forEach(function (f) {
        if (!porDia[f.dia]) return;
        porDia[f.dia].p += f.personas; porDia[f.dia].v += f.visitas;
        porPag[f.pagina] = (porPag[f.pagina] || 0) + f.visitas;
      });
      function total(n) { return dias.slice(-n).reduce(function (s, d) { return { p: s.p + porDia[d].p, v: s.v + porDia[d].v }; }, { p: 0, v: 0 }); }
      function caja(t, n) { var x = total(n); return '<div><span>' + t + '</span><b>' + P.numero(x.p) + '</b><span>' + (x.p === 1 ? 'persona' : 'personas') + ' · ' + cuantas(x.v, 'página vista', 'páginas vistas') + '</span></div>'; }
      var max = Math.max.apply(null, dias.map(function (d) { return porDia[d].p; }));
      var h = '<div class="vis-totales">' + caja('Hoy', 1) + caja('Últimos 7 días', 7) + caja('Últimos 30 días', 30) + '</div>' +
        '<p class="ayuda">Cada persona se cuenta una vez por día y por aparato. Si alguien entra dos días distintos, suma dos.</p>';
      if (!total(DIAS_VISITAS).v) { cont.innerHTML = h + '<div class="mensaje info">Todavía no hay visitas registradas.</div>'; return; }
      h += '<h3 class="vis-titulo">Personas por día</h3><div class="vis-grafico"><div class="vis-barras">' + dias.map(function (d) {
        var x = porDia[d], txt = diaLargo(d) + ': ' + cuantas(x.p, 'persona', 'personas') + ', ' + cuantas(x.v, 'página vista', 'páginas vistas');
        return '<button type="button" data-globo-vis="' + esc(txt) + '" aria-label="' + esc(txt) + '"><i style="height:' + (max && x.p ? Math.max(3, x.p / max * 100) : 0) + '%"></i></button>';
      }).join('') + '</div><div class="vis-globo" hidden></div><div class="vis-ejes"><span>' + diaCorto(dias[0]) + '</span><span>Máximo en un día: ' + P.numero(max) + '</span><span>Hoy</span></div></div>';
      h += '<h3 class="vis-titulo">Qué miran (últimos 30 días)</h3><table class="vis-tabla"><thead><tr><th>Página</th><th>Veces vista</th></tr></thead><tbody>' +
        Object.keys(porPag).sort(function (a, b) { return porPag[b] - porPag[a]; }).map(function (p) { return '<tr><td>' + esc(PAGINAS[p] || p) + '</td><td>' + P.numero(porPag[p]) + '</td></tr>'; }).join('') + '</tbody></table>';
      h += '<details style="margin-top:18px"><summary style="cursor:pointer;min-height:44px;display:list-item">Ver día por día</summary><table class="vis-tabla"><thead><tr><th>Día</th><th>Personas</th><th>Páginas vistas</th></tr></thead><tbody>' +
        dias.slice().reverse().map(function (d) { return '<tr><td>' + esc(diaLargo(d)) + '</td><td>' + P.numero(porDia[d].p) + '</td><td>' + P.numero(porDia[d].v) + '</td></tr>'; }).join('') + '</tbody></table></details>';
      cont.innerHTML = h;
    }).catch(function (e) {
      if (e && e.sinSesion) return;
      cont.innerHTML = '<div class="mensaje ' + (e && e.status === 404 ? 'info">El contador todavía no está activado en Supabase.' : 'error">No se pudieron cargar las visitas. Probá de nuevo en un rato.') + '</div>';
    });
  }
  function globoVisitas(e) {
    var b = e.target.closest && e.target.closest('[data-globo-vis]'), g = document.querySelector('.vis-globo'); if (!g) return;
    if (!b) { g.hidden = true; return; }
    g.textContent = b.dataset.globoVis; g.hidden = false;
    var ancho = g.parentNode.clientWidth, medio = g.offsetWidth / 2, x = b.offsetLeft + b.offsetWidth / 2;
    g.style.left = Math.max(medio, Math.min(ancho - medio, x)) + 'px';
  }

  // ================= Eventos =================
  function iniciarPanel() {
    mostrar('cargando');
    // Quién es el dueño lo decide Supabase (función es_admin); el email no está escrito en el sitio
    return rest('POST', 'rpc/es_admin', {}).then(function (esDueno) {
      if (esDueno !== true) { borrarSesion(); throw { noEsAdmin: true }; }
      return cargarTodo();
    }).then(function (d) {
      datos = d; porCodigo = {}; datos.forEach(function (r) { porCodigo[r.codigo] = r; });
      $('filtro-cat').innerHTML = '<option value="">Todas</option>' + unicos(datos.map(function (r) { return r.categoria; })).map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('');
      resumen(); pintarLista(); pintarNuevo(); mostrar('panel');
      try { localStorage.setItem('pachalito-no-contar', '1'); } catch (e) {} // las visitas del dueño no se cuentan
    }).catch(function (e) {
      if (e && e.sinSesion) return;
      if (e && e.noEsAdmin) { mostrar('login'); msg('msg-login', 'error', 'Esta cuenta no puede administrar la página.'); return; }
      mostrar('login'); msg('msg-login', 'error', 'No se pudieron cargar los productos. Si Supabase está pausado, reactivalo desde supabase.com y volvé a entrar.');
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    var modo = 'entrar';
    var volver = location.origin + location.pathname;
    function ponerModo(m) {
      modo = m; msg('msg-login', '', '');
      $('titulo-login').textContent = { entrar: 'Iniciar sesión', olvide: 'Recuperar contraseña' }[m];
      $('btn-login').textContent = { entrar: 'Entrar', olvide: 'Mandarme el mail' }[m];
      $('campo-clave').hidden = m === 'olvide'; $('clave').required = m !== 'olvide';
      document.querySelectorAll('[data-modo]').forEach(function (x) { x.hidden = m === 'entrar' ? x.dataset.modo === 'entrar' : x.dataset.modo !== 'entrar'; });
    }
    document.querySelectorAll('[data-modo]').forEach(function (x) { x.addEventListener('click', function () { ponerModo(x.dataset.modo); }); });
    function post(ruta, cuerpo) {
      return fetch(C.supabaseUrl + '/auth/v1/' + ruta, { method: 'POST', headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
        .then(function (r) { return r.text().then(function (x) { var j = x ? JSON.parse(x) : {}; if (!r.ok) throw j; return j; }); });
    }
    function textoAuth(err) {
      var t = (err && (err.error_description || err.msg || err.message || err.error_code)) || '';
      if (/invalid login|invalid_credentials/i.test(t)) return 'Email o contraseña incorrectos.';
      if (/rate limit|too many|over_email_send/i.test(t)) return 'Se pidieron demasiados mails seguidos. Esperá una hora y probá de nuevo.';
      if (/password/i.test(t)) return 'La contraseña tiene que tener al menos 8 caracteres.';
      return 'No se pudo completar. ' + esc(t);
    }
    $('form-login').addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('email').value.trim().toLowerCase(), clave = $('clave').value;
      msg('msg-login', 'info', modo === 'entrar' ? 'Entrando…' : 'Enviando…');
      if (modo === 'olvide') {
        post('recover?redirect_to=' + encodeURIComponent(volver), { email: email }).then(function () {
          msg('msg-login', 'ok', '✓ Si <b>' + esc(email) + '</b> es la cuenta de administración, te llega un mail con un link para elegir una contraseña nueva. Si no llega, mirá en Spam.');
        }).catch(function (err) { msg('msg-login', 'error', textoAuth(err)); });
      } else {
        auth('password', { email: email, password: clave }).then(function (d) {
          guardarSesion(d); $('clave').value = ''; msg('msg-login', '', ''); iniciarPanel();
        }).catch(function (err) { msg('msg-login', 'error', textoAuth(err)); });
      }
    });
    $('form-clave').addEventListener('submit', function (e) {
      e.preventDefault();
      var a1 = $('nueva1').value, a2 = $('nueva2').value;
      if (a1.length < 8) { msg('msg-clave', 'error', 'La contraseña tiene que tener al menos 8 caracteres.'); return; }
      if (a1 !== a2) { msg('msg-clave', 'error', 'Las dos contraseñas no coinciden.'); return; }
      msg('msg-clave', 'info', 'Guardando…');
      token().then(function (t) {
        return fetch(C.supabaseUrl + '/auth/v1/user', { method: 'PUT', headers: { apikey: C.supabaseKey, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: a1 }) });
      }).then(function (r) { if (!r.ok) return r.json().then(function (j) { throw j; }); iniciarPanel(); })
        .catch(function (err) { msg('msg-clave', 'error', textoAuth(err)); });
    });

    // Al volver del link del mail para recuperar la contraseña (es el único link que se acepta)
    var vuelta = new URLSearchParams(location.hash.slice(1)), arranque = null;
    if (vuelta.get('error_description')) {
      history.replaceState(null, '', location.pathname); borrarSesion(); arranque = 'link-vencido';
    } else if (vuelta.get('access_token') && vuelta.get('type') === 'recovery') {
      guardarSesion({ access_token: vuelta.get('access_token'), refresh_token: vuelta.get('refresh_token'), expires_in: +vuelta.get('expires_in') || 3600 });
      history.replaceState(null, '', location.pathname);
      arranque = 'clave';
    }

    $('salir').addEventListener('click', function () {
      var s = sesion(); borrarSesion(); anularSesion(s, 'global'); datos = []; mostrar('login');
    });
    setInterval(cerrarSiVencio, 60000);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cerrarSiVencio(); });

    document.querySelectorAll('[data-pestana]').forEach(function (b) {
      b.addEventListener('click', function () {
        document.querySelectorAll('[data-pestana]').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
        document.querySelectorAll('[data-panel]').forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== b.dataset.pestana; });
        if (b.dataset.pestana === 'visitas') pintarVisitas();
        if (b.dataset.pestana === 'adicionales') pintarAdicionales();
      });
    });

    var t;
    ['buscar-admin'].forEach(function (id) { $(id).addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { abierto = null; pintarLista(); }, 150); }); });
    ['filtro-cat', 'filtro-sinprecio', 'filtro-oculto', 'filtro-consultar'].forEach(function (id) { $(id).addEventListener('change', function () { abierto = null; pintarLista(); }); });

    ['mouseover', 'focusin', 'click'].forEach(function (ev) { $('visitas-cont').addEventListener(ev, globoVisitas); });
    $('visitas-cont').addEventListener('mouseleave', globoVisitas);

    var lista = $('lista-admin');
    // Precio rápido: se guarda al salir del casillero o con Enter
    lista.addEventListener('change', function (e) {
      var el = e.target;
      if (el.dataset.precio) {
        var c = el.dataset.precio, p = leerPrecio(el.value);
        if (isNaN(p)) { estado(c, 'error', 'Precio inválido'); return; }
        if (p === porCodigo[c].precio) return;
        estado(c, '', 'Guardando…');
        cambiar(c, { precio: p }).then(function (r) { el.value = r.precio == null ? '' : P.numero(r.precio); estado(c, 'ok', '✓ Guardado'); resumen(); }, function (err) { estado(c, 'error', 'No se guardó'); alertar(err); });
      } else if (el.dataset.activo) {
        var c2 = el.dataset.activo;
        estado(c2, '', 'Guardando…');
        cambiar(c2, { activo: el.checked }).then(function () { estado(c2, 'ok', el.checked ? '✓ Visible' : '✓ Oculto'); resumen(); }, function (err) { el.checked = !el.checked; estado(c2, 'error', 'No se guardó'); alertar(err); });
      } else if (el.dataset.mostrar) {
        var c3 = el.dataset.mostrar;
        estado(c3, '', 'Guardando…');
        cambiar(c3, { mostrar_precio: el.checked }).then(function () { estado(c3, 'ok', el.checked ? '✓ Precio visible' : '✓ A consultar'); resumen(); }, function (err) { el.checked = !el.checked; estado(c3, 'error', 'No se guardó. ¿Corriste 5_precio_a_consultar.sql?'); alertar(err); });
      } else if (el.dataset.fotoGrupo || el.dataset.fotoPropia) {
        cambiarFoto(el);
      }
    });
    lista.addEventListener('input', function (e) { if (e.target.dataset.compartir) verCompartir(e.target); });
    lista.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.dataset.precio) { e.preventDefault(); e.target.blur(); } });

    lista.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.editar) { if (abierto === b.dataset.editar) { abierto = null; document.querySelectorAll('.editor').forEach(function (x) { x.remove(); }); } else abrirEditor(b.dataset.editar); }
      else if (b.hasAttribute('data-cerrar')) { abierto = null; b.closest('.editor').remove(); }
      else if (b.dataset.guardar) guardarEditor(b.dataset.guardar, b);
      else if (b.dataset.duplicar) { pintarNuevo(porCodigo[b.dataset.duplicar]); document.querySelector('[data-pestana="nuevo"]').click(); window.scrollTo(0, 0); $('n-codigo').focus(); }
      else if (b.dataset.borrar) borrarProducto(b.dataset.borrar);
      else if (b.dataset.fotoQuitar) { if (confirm('¿Quitar esta foto?')) quitarPropia(b.dataset.de, +b.dataset.fotoQuitar); }
      else if (b.dataset.fotoPrimera) ponerPrimera(b.dataset.de, +b.dataset.fotoPrimera);
      else if (b.dataset.compartirOk) aplicarCompartir(b.dataset.compartirOk, b);
    });

    $('elegir-fotos').addEventListener('change', function () { elegirFotos(this); });
    $('subir-fotos').addEventListener('click', subirMuchasFotos);
    $('adic-chica-m2').addEventListener('input', ayudaChica);
    $('form-adicionales').addEventListener('submit', function (e) { e.preventDefault(); guardarAdicionales(); });
    $('revisar-lista').addEventListener('click', revisarLista);
    $('aplicar-lista').addEventListener('click', aplicarLista);
    $('texto-lista').addEventListener('input', function () { $('aplicar-lista').disabled = true; });

    $('form-nuevo-cont').addEventListener('click', function (e) {
      if (e.target.id !== 'crear') return;
      var form = document.querySelector('[data-form="nuevo"]'), r;
      try { r = leerFormulario(form); } catch (err) { msg('msg-nuevo', 'error', err); return; }
      if (!r.codigo) { msg('msg-nuevo', 'error', 'Falta el código.'); return; }
      if (porCodigo[r.codigo]) { msg('msg-nuevo', 'error', 'Ya existe un producto con el código ' + esc(r.codigo) + '.'); return; }
      var base = datos.filter(function (x) { return x.categoria === r.categoria && x.producto === r.producto && x.material === r.material && x.variante === r.variante && x.foto; })[0];
      if (base) r.foto = base.foto;
      msg('msg-nuevo', 'info', 'Guardando…');
      rest('POST', 'productos', r, 'return=representation').then(function (filas) {
        if (!filas || !filas.length) throw { sinPermiso: true };
        datos.push(filas[0]); porCodigo[r.codigo] = filas[0]; limpiarCacheCatalogo(); resumen();
        pintarNuevo();
        msg('msg-nuevo', 'ok', '✓ Se agregó <b>' + esc(r.nombre) + '</b>' + (r.precio == null ? ' (sin precio, no se muestra hasta que le cargues uno)' : '') + '.' + (base ? ' Usa la misma foto que los demás ' + esc(r.producto) + '.' : ''));
      }).catch(function (err) { msg('msg-nuevo', 'error', textoError(err)); });
    });

    if (arranque === 'clave') mostrar('clave');
    else if (arranque === 'link-vencido') { mostrar('login'); msg('msg-login', 'error', 'El link del mail ya no es válido (vencen al rato). Pedí uno nuevo.'); }
    else if (sesion()) iniciarPanel(); else mostrar('login');
  });

  function alertar(err) { if (err && (err.sinPermiso || err.sinSesion)) { var c = document.querySelector('#resumen'); c.innerHTML = '<span style="color:#A80008">' + textoError(err) + '</span>'; } }

  function guardarEditor(codigo, boton) {
    var form = document.querySelector('[data-form="' + CSS.escape(codigo) + '"]'), r;
    try { r = leerFormulario(form); } catch (err) { msgEditor('error', err); return; }
    delete r.codigo;
    boton.disabled = true; msgEditor('info', 'Guardando…');
    cambiar(codigo, r).then(function () {
      boton.disabled = false; resumen(); pintarLista(); msgEditor('ok', '✓ Cambios guardados. Ya se ven en la página.');
    }, function (err) { boton.disabled = false; msgEditor('error', textoError(err)); });
  }

  function borrarProducto(codigo) {
    var r = porCodigo[codigo];
    if (!confirm('¿Eliminar "' + r.nombre + '" (' + codigo + ')? No se puede deshacer.\n\nSi solo querés que no se vea por un tiempo, destildá "Visible".')) return;
    rest('DELETE', 'productos?' + filtroCodigo(codigo), null, 'return=representation').then(function (filas) {
      if (!filas || !filas.length) throw { sinPermiso: true };
      datos = datos.filter(function (x) { return x.codigo !== codigo; }); delete porCodigo[codigo];
      P.listaFotos(r.imagen).forEach(borrarFoto);
      abierto = null; limpiarCacheCatalogo(); resumen(); pintarLista();
    }).catch(function (err) { msgEditor('error', textoError(err)); });
  }

  // Sube una foto a un producto: propia (solo ese) o del grupo (todas sus medidas)
  // sumar: la agrega a las fotos propias que ya tiene, en vez de reemplazarlas
  var MAX_FOTOS = 6;
  function fotoAProducto(codigo, archivo, grupal, sumar) {
    var r = porCodigo[codigo];
    var viejo = grupal ? [r.foto] : sumar ? [] : P.listaFotos(r.imagen);
    if (sumar && P.listaFotos(r.imagen).length >= MAX_FOTOS) return Promise.reject(new Error('Ya tiene ' + MAX_FOTOS + ' fotos, que es el máximo. Quitá una para subir otra.'));
    var base = grupal ? (r.foto ? r.foto.replace(/-\d{10,}$/, '') : slug([r.producto, r.material, r.variante].join(' ')) || slug(codigo)) : 'p-' + slug(codigo);
    var nuevo = base + '-' + Date.now();
    return prepararFoto(archivo).then(function (blob) { return subirFoto(nuevo, blob); }).then(function () {
      if (!grupal) return cambiar(codigo, { imagen: (sumar ? P.listaFotos(r.imagen) : []).concat(nuevo).join('|') });
      if (!r.foto) {
        var medidas = datos.filter(function (x) { return x.codigo === codigo || (!x.foto && mismoProducto(x, r)); }).map(function (x) { return x.codigo; });
        return cambiarVarios(medidas, { foto: nuevo });
      }
      return rest('PATCH', 'productos?foto=eq.' + encodeURIComponent(r.foto), { foto: nuevo }, 'return=representation').then(function (filas) {
        if (!filas || !filas.length) throw { sinPermiso: true };
        filas.forEach(function (f) { if (porCodigo[f.codigo]) porCodigo[f.codigo].foto = f.foto; });
        limpiarCacheCatalogo();
      });
    }).then(function () { viejo.forEach(borrarFoto); });
  }

  // Cambia los mismos campos en muchos artículos (de a 50)
  function cambiarVarios(codigos, campos) {
    var tandas = [];
    for (var i = 0; i < codigos.length; i += 50) tandas.push(codigos.slice(i, i + 50));
    return tandas.reduce(function (pr, t) {
      return pr.then(function () {
        var filtro = 'codigo=in.(' + t.map(function (c) { return encodeURIComponent('"' + String(c).replace(/"/g, '') + '"'); }).join(',') + ')';
        return rest('PATCH', 'productos?' + filtro, campos, 'return=representation').then(function (filas) {
          if (!filas || !filas.length) throw { sinPermiso: true };
          filas.forEach(function (f) { if (porCodigo[f.codigo]) { Object.assign(porCodigo[f.codigo], f); porCodigo[f.codigo]._t = null; } });
        });
      });
    }, Promise.resolve()).then(function () { limpiarCacheCatalogo(); });
  }
  function mismoProducto(a, b) { return a.categoria === b.categoria && a.producto === b.producto && a.material === b.material && a.variante === b.variante; }

  // ================= Compartir la foto del grupo con otros artículos =================
  function coincidenCon(texto) {
    var t = String(texto || '').trim(); if (t.length < 2) return [];
    var cod = t.toUpperCase(), pal = norm(t);
    return datos.filter(function (x) { return String(x.codigo).toUpperCase().indexOf(cod) === 0 || norm(x.nombre).indexOf(pal) >= 0; });
  }
  function verCompartir(input) {
    var ed = input.closest('.editor'), r = porCodigo[input.dataset.compartir];
    var lista = coincidenCon(input.value), cont = ed.querySelector('[data-compartir-lista]'), btn = ed.querySelector('[data-compartir-ok]');
    var faltan = lista.filter(function (x) { return x.foto !== (r.foto || P.listaFotos(r.imagen)[0]); });
    if (!input.value.trim()) { cont.innerHTML = ''; btn.hidden = true; return; }
    if (!lista.length) { cont.innerHTML = '<div class="mensaje error">No hay artículos con ese código o palabra.</div>'; btn.hidden = true; return; }
    var h = '<div class="mensaje info"><b>' + lista.length + (lista.length === 1 ? ' artículo' : ' artículos') +
      (faltan.length < lista.length ? ' (' + (lista.length - faltan.length) + (lista.length - faltan.length === 1 ? ' ya tiene' : ' ya tienen') + ' esta foto)' : '') + ':</b>' +
      lista.slice(0, 40).map(function (x) { return esc(x.codigo) + ' · ' + esc(x.nombre) + (x.imagen ? ' <i>(tiene foto propia, sigue usando la suya)</i>' : ''); }).join('<br>') +
      (lista.length > 40 ? '<br>… y ' + (lista.length - 40) + ' más' : '') + '</div>';
    cont.innerHTML = h;
    btn.hidden = !faltan.length;
    btn.textContent = 'Usar esta foto en ' + faltan.length + (faltan.length === 1 ? ' artículo' : ' artículos');
  }
  function aplicarCompartir(codigo, btn) {
    var ed = btn.closest('.editor'), input = ed.querySelector('[data-compartir]'), r = porCodigo[codigo];
    var foto = r.foto || P.listaFotos(r.imagen)[0]; if (!foto) return;
    var codigos = coincidenCon(input.value).filter(function (x) { return x.foto !== foto; }).map(function (x) { return x.codigo; });
    if (!codigos.length) return;
    btn.disabled = true; msgEditor('info', 'Guardando…');
    // Si este artículo solo tenía foto propia, pasa a ser la foto del grupo
    var antes = r.foto ? Promise.resolve() : cambiar(codigo, P.listaFotos(r.imagen).length > 1 ? { foto: foto } : { foto: foto, imagen: null });
    antes.then(function () { return cambiarVarios(codigos, { foto: foto }); }).then(function () {
      pintarLista();
      msgEditor('ok', '✓ Listo: ' + codigos.length + (codigos.length === 1 ? ' artículo usa' : ' artículos usan') + ' esta foto. Si después cambiás la foto del grupo, se cambia en todos.');
    }).catch(function (err) { btn.disabled = false; msgEditor('error', textoError(err)); });
  }

  function cambiarFoto(input) {
    var archivos = Array.prototype.slice.call(input.files || []); if (!archivos.length) return;
    var grupal = !!input.dataset.fotoGrupo, codigo = input.dataset.fotoGrupo || input.dataset.fotoPropia, total = archivos.length, hechas = 0;
    // De a una y en orden, para que queden como se eligieron
    archivos.reduce(function (antes, f) {
      return antes.then(function () {
        msgEditor('info', total > 1 ? 'Subiendo foto ' + (hechas + 1) + ' de ' + total + '…' : 'Subiendo foto…');
        return fotoAProducto(codigo, f, grupal, !grupal).then(function () { hechas++; });
      });
    }, Promise.resolve()).then(function () {
      pintarLista(); msgEditor('ok', total > 1 ? '✓ Se agregaron ' + total + ' fotos.' : '✓ Foto ' + (grupal ? 'actualizada.' : 'agregada.'));
    }).catch(function (err) {
      if (hechas) pintarLista();
      msgEditor('error', (hechas ? 'Se subieron ' + hechas + ' de ' + total + '. ' : '') + (err && err.message ? esc(err.message) : textoError(err)));
    });
  }

  // ================= Muchas fotos (el nombre del archivo es el código) =================
  var fotosElegidas = [];
  function claveCodigo(s) { return String(s || '').toUpperCase().replace(/\s*\(\d+\)$/, '').replace(/[\s_]+/g, '').replace(/,/g, '.').replace(/\//g, '-'); }
  function codigoDeArchivo(nombre) {
    var sin = nombre.replace(/\.[a-z0-9]{2,5}$/i, ''), k = claveCodigo(sin);
    if (porCodigo[sin]) return sin;
    for (var i = 0; i < datos.length; i++) if (claveCodigo(datos[i].codigo) === k) return datos[i].codigo;
    return null;
  }
  function elegirFotos(input) {
    fotosElegidas = Array.prototype.map.call(input.files || [], function (f) { return { archivo: f, codigo: codigoDeArchivo(f.name) }; });
    var ok = fotosElegidas.filter(function (x) { return x.codigo; }), no = fotosElegidas.filter(function (x) { return !x.codigo; });
    var h = '';
    if (ok.length) h += '<div class="mensaje ok"><b>' + ok.length + (ok.length === 1 ? ' foto lista' : ' fotos listas') + ' para subir:</b><br>' +
      ok.map(function (x) { return esc(x.archivo.name) + ' → ' + esc(porCodigo[x.codigo].nombre); }).join('<br>') + '</div>';
    if (no.length) h += '<div class="mensaje error"><b>' + no.length + (no.length === 1 ? ' foto no coincide' : ' fotos no coinciden') + ' con ningún código</b> (no se van a subir):<br>' +
      no.map(function (x) { return esc(x.archivo.name); }).join('<br>') + '<br>Revisá que el nombre sea exactamente el código del producto.</div>';
    $('msg-fotos').innerHTML = h;
    $('subir-fotos').disabled = !ok.length;
    $('subir-fotos').textContent = ok.length ? 'Subir ' + ok.length + (ok.length === 1 ? ' foto' : ' fotos') : 'Subir fotos';
  }
  function subirMuchasFotos() {
    var lista = fotosElegidas.filter(function (x) { return x.codigo; }), grupal = $('fotos-grupo').checked, hechas = 0, fallas = [];
    if (!lista.length) return;
    $('subir-fotos').disabled = true; $('elegir-fotos').disabled = true;
    function siguiente(i) {
      if (i >= lista.length) {
        $('elegir-fotos').disabled = false; $('elegir-fotos').value = ''; fotosElegidas = [];
        $('subir-fotos').textContent = 'Subir fotos';
        $('msg-fotos').innerHTML = '<div class="mensaje ' + (fallas.length ? 'error' : 'ok') + '">✓ Se subieron ' + hechas + ' de ' + lista.length + ' fotos. Ya se ven en la página.' +
          (fallas.length ? '<br>No se pudieron subir: ' + fallas.map(esc).join(', ') + '. Probá de nuevo con esas.' : '') + '</div>';
        pintarLista(); return;
      }
      var x = lista[i], repetida = !grupal && lista.slice(0, i).some(function (y) { return y.codigo === x.codigo && y.ok; });
      $('msg-fotos').innerHTML = '<div class="mensaje info">Subiendo ' + (i + 1) + ' de ' + lista.length + ': ' + esc(x.archivo.name) + '…</div>';
      fotoAProducto(x.codigo, x.archivo, grupal, repetida).then(function () { hechas++; x.ok = true; }, function (err) {
        fallas.push(x.archivo.name);
        if (err && (err.sinPermiso || err.sinSesion)) { i = lista.length; }
      }).then(function () { siguiente(i + 1); });
    }
    siguiente(0);
  }

  function quitarPropia(codigo, i) {
    var l = P.listaFotos(porCodigo[codigo].imagen), viejo = l.splice(i, 1)[0];
    cambiar(codigo, { imagen: l.join('|') || null }).then(function () { borrarFoto(viejo); pintarLista(); msgEditor('ok', l.length ? '✓ Foto quitada.' : '✓ Ahora usa la foto del grupo.'); }, function (err) { msgEditor('error', textoError(err)); });
  }
  function ponerPrimera(codigo, i) {
    var l = P.listaFotos(porCodigo[codigo].imagen); l.unshift(l.splice(i, 1)[0]);
    cambiar(codigo, { imagen: l.join('|') }).then(function () { pintarLista(); msgEditor('ok', '✓ Ahora es la foto principal.'); }, function (err) { msgEditor('error', textoError(err)); });
  }
})();
