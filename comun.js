// Maderas Pachalito — funciones que usan todas las páginas
(function () {
  var C = window.CONFIG || {};
  var CLAVE_PEDIDO = 'pachalito-pedido';
  var fmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });

  function pesos(n) { return '$' + fmt.format(Math.round(n || 0)); }
  function numero(n) { return String(+(+n).toFixed(2)).replace('.', ','); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- Pedido guardado en el navegador ----------
  function leerPedido() {
    try { return JSON.parse(localStorage.getItem(CLAVE_PEDIDO)) || []; } catch (e) { return []; }
  }
  function guardarPedido(items) {
    try { localStorage.setItem(CLAVE_PEDIDO, JSON.stringify(items)); } catch (e) {}
    actualizarGlobo();
    document.dispatchEvent(new CustomEvent('pedido-cambio'));
  }
  function totalPedido(items) {
    return items.reduce(function (s, it) { return s + (it.precio || 0) * (1 + (it.recargo || 0) / 100) * it.cant * (it.m2 || 1) + (it.extra || 0) * it.cant; }, 0);
  }

  // ---------- WhatsApp ----------
  function linkWhatsApp(texto) {
    var num = String(C.whatsapp || '').replace(/\D/g, '');
    return 'https://wa.me/' + num + '?text=' + encodeURIComponent(texto || '');
  }

  function actualizarGlobo() {
    var n = leerPedido().length;
    document.querySelectorAll('[data-globo]').forEach(function (el) {
      el.textContent = n;
      el.hidden = n === 0;
    });
    // Barra "Ver pedido" del celular en Inicio, Servicios y Contacto (en Productos la maneja catalogo.js)
    var barra = document.querySelector('[data-barra-pedido]'), items = leerPedido(), total = totalPedido(items);
    if (barra) {
      barra.hidden = n === 0;
      barra.querySelector('small').textContent = n + (n === 1 ? ' producto' : ' productos') + ' en el pedido';
      barra.querySelector('b').textContent = total ? pesos(total) : 'A consultar';
      document.body.classList.toggle('con-barra', n > 0);
    }
  }

  // Completa los datos de contacto desde config.js
  function completarDatos() {
    var faltan = { direccion: '[Dirección]', horarios: '[Horarios]', telefono: '[Teléfono]', email: '[Email]' };
    document.querySelectorAll('[data-dato]').forEach(function (el) {
      var k = el.getAttribute('data-dato');
      var v = C[k];
      if (k === 'direccion' && v) v = v + (C.localidad ? ', ' + C.localidad : '');
      if (k === 'email' && !v) { (el.closest('.lista-datos > div') || el).hidden = true; return; }
      if (k === 'retiro') { var cont = el.closest('[data-si-retiro]') || el; cont.hidden = !v; el.textContent = v || ''; return; }
      if (v) { el.textContent = v; el.classList.remove('falta'); }
      else { el.textContent = faltan[k] || ''; el.classList.add('falta'); }
    });
    document.querySelectorAll('[data-whatsapp]').forEach(function (el) {
      el.href = linkWhatsApp(el.getAttribute('data-whatsapp') || 'Hola! Les escribo desde la página web.');
      el.target = '_blank'; el.rel = 'noopener';
    });
    document.querySelectorAll('[data-mapa]').forEach(function (el) {
      if (!C.direccion) { el.remove(); return; }
      var q = encodeURIComponent(C.direccion + ', ' + (C.localidad || '') + ', Buenos Aires');
      var f = document.createElement('iframe');
      f.className = 'mapa'; f.loading = 'lazy'; f.title = 'Mapa de cómo llegar';
      f.referrerPolicy = 'no-referrer-when-downgrade';
      f.src = 'https://www.google.com/maps?q=' + q + '&output=embed';
      el.replaceWith(f);
    });
    document.querySelectorAll('[data-anio]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  }

  // Fotos que no cargan: se sacan (data-si-falla="quitar") o prueban con la foto general ("otra", en catalogo.js).
  // Va acá y no en cada imagen porque la política de seguridad no permite código adentro del HTML.
  document.addEventListener('error', function (e) {
    var t = e.target, falla = t && t.tagName === 'IMG' && t.getAttribute('data-si-falla');
    if (falla === 'quitar') t.remove();
    else if (falla === 'otra' && window.fotoFalla) window.fotoFalla(t);
    if (t && t.tagName === 'IMG' && t.hasAttribute('data-opcional')) t.style.visibility = 'hidden';
  }, true);

  // ---------- Fotos de categorías armadas con las fotos de sus productos ----------
  // Estas categorías no tienen un archivo img/cat-....jpg: muestran hasta 4 fotos de sus productos.
  // Si se sube el archivo de una, sacarla de esta lista.
  var CAT_CON_FOTOS_DE_PRODUCTOS = ['Decks y revestimientos', 'Aislantes', 'Protectores y barnices'];
  // Un artículo puede tener varias fotos propias: los nombres van en `imagen`, separados por "|". La primera es la principal.
  function listaFotos(v) { return String(v || '').split('|').filter(Boolean); }
  function urlFoto(f) {
    f = listaFotos(f)[0] || '';
    return /^https?:/.test(f) ? f : C.supabaseUrl + '/storage/v1/object/public/productos/' + encodeURIComponent(f) + '.jpg';
  }
  // filas: productos de una categoría. Primero una foto de cada sección y después completa con otras.
  function mosaico(filas, max) {
    var secciones = {}, primeras = [], resto = [];
    filas.forEach(function (r) {
      var f = r.imagen || r.foto; if (!f) return;
      var url = urlFoto(f), p = r.producto || 'Otros';
      if (secciones[p]) resto.push(url); else { secciones[p] = 1; primeras.push(url); }
    });
    var urls = primeras.concat(resto).filter(function (u, i, t) { return t.indexOf(u) === i; }).slice(0, max || 4);
    return urls.map(function (u) { return '<img src="' + esc(u) + '" alt="" loading="lazy" data-si-falla="quitar">'; }).join('');
  }

  // Aviso de la calculadora de techos: va en el WhatsApp del pedido y en "Copiar lista"
  var AVISO_CALCULO = 'El cálculo es orientativo: la persona a cargo de la obra debe verificar cantidades y medidas. Una vez confirmado el pedido, no se aceptan cambios ni devoluciones por diferencias de cálculo o de medidas.';

  // ---------- Contador de visitas (se ve solo en Administración) ----------
  // Suma 1 a la página de hoy en Supabase. No guarda ningún dato de quien visita: en su navegador queda
  // solo la fecha de la última visita, para contar a cada persona una vez por día.
  // No cuenta robots, pruebas, ni los aparatos donde el dueño entró a Administración.
  var PAGINAS_CONTADAS = ['index', 'productos', 'servicios', 'calculadora', 'contacto'];
  function contarVisita() {
    var pagina = (location.pathname.split('/').pop() || 'index').replace(/\.html$/, '');
    if (PAGINAS_CONTADAS.indexOf(pagina) < 0 || !C.supabaseUrl) return;
    if (navigator.webdriver || /bot|crawl|spider|slurp|facebookexternalhit|preview|lighthouse/i.test(navigator.userAgent)) return;
    if (/^(localhost|127\.|$)/.test(location.hostname)) return;
    var hoy = new Date().toDateString(), nueva = false;
    try {
      if (localStorage.getItem('pachalito-no-contar')) return;
      nueva = localStorage.getItem('pachalito-visita') !== hoy;
      if (nueva) localStorage.setItem('pachalito-visita', hoy);
    } catch (e) {}
    fetch(C.supabaseUrl + '/rest/v1/rpc/contar_visita', {
      method: 'POST', keepalive: true, headers: { apikey: C.supabaseKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_pagina: pagina, p_nueva: nueva })
    }).catch(function () {});
  }

  window.PACHALITO = {
    AVISO_CALCULO: AVISO_CALCULO,
    CAT_CON_FOTOS_DE_PRODUCTOS: CAT_CON_FOTOS_DE_PRODUCTOS, urlFoto: urlFoto, listaFotos: listaFotos, mosaico: mosaico,
    C: C, pesos: pesos, numero: numero, esc: esc,
    leerPedido: leerPedido, guardarPedido: guardarPedido, totalPedido: totalPedido,
    linkWhatsApp: linkWhatsApp
  };

  document.addEventListener('DOMContentLoaded', function () {
    completarDatos();
    actualizarGlobo();
    contarVisita();
  });
})();
