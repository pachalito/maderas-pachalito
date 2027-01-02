// Maderas Pachalito — lista de cortes: dibujo, Excel, CSV e impresión
document.addEventListener('DOMContentLoaded', function () {
  var D = window.DIBUJO_CORTE, P = window.PACHALITO, esc = P.esc;
  var q = new URLSearchParams(location.hash.slice(1)), crudo = (location.hash.match(/[#&]d=([^&]*)/) || [])[1] || '';
  // Se lee sin decodificar, para no confundir una coma del nombre con las que separan (salvo que otro programa las haya cambiado)
  var cortes = D.decodificar(crudo.indexOf(',') >= 0 ? crudo : q.get('d'));
  // El título va acá y no en el HTML para que WhatsApp no arme otra tarjeta con el mismo link
  document.title = 'Lista de cortes · Maderas Pachalito';
  var cliente = q.get('n') || '', celular = q.get('t') || '', fecha = q.get('f') || '';
  var fechaTxt = /^\d{4}-\d{2}-\d{2}$/.test(fecha) ? fecha.split('-').reverse().join('/') : '';
  if (cliente || celular || fechaTxt) {
    var dc = document.getElementById('datos-cliente');
    dc.innerHTML = [cliente ? '<b>Cliente:</b> ' + esc(cliente) : '', celular ? '<b>Celular:</b> ' + esc(celular) : '', fechaTxt ? '<b>Fecha:</b> ' + fechaTxt : ''].filter(Boolean).join(' · ');
    dc.hidden = false;
  }
  // Datos del cliente para las descargas
  var CABECERA = [cliente ? ['Cliente', cliente] : null, celular ? ['Celular', celular] : null, fechaTxt ? ['Fecha', fechaTxt] : null].filter(Boolean);
  function nombreArchivo(ext) {
    var c = cliente.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
    return 'cortes-' + (c || 'pachalito') + '-' + (fechaTxt ? fecha : hoyTxt()) + '.' + ext;
  }
  var h = '';
  cortes.forEach(function (c, i) {
    var f = c.forma;
    h += '<section class="pieza-dibujo"><h2>' + (cortes.length > 1 ? (i + 1) + '. ' : '') + esc(c.nombre) + '</h2>' +
      '<p class="det">' + P.numero(c.cant) + (c.cant == 1 ? ' pieza' : ' piezas') + ' de ' + P.numero(c.a) + ' x ' + P.numero(c.l) + ' cm</p>' +
      D.svg(c.a, c.l, f, { cotas: true }) +
      '<p class="forma-txt">' + esc(D.texto(f, c.a, c.l) || 'Puntas rectas, sin matar filo.') + '</p></section>';
  });
  document.getElementById('piezas').innerHTML = h || '<p class="aviso">No hay piezas para mostrar. Revisá que el link esté completo.</p>';
  document.getElementById('imprimir').onclick = function () { window.print(); };

  // ---------- Descargas: Excel (.xlsx, con dibujo) y CSV ----------
  var PUNTA_COD = ['ARR-IZQ', 'ARR-DER', 'ABA-DER', 'ABA-IZQ'], BORDE_COD = ['ARR', 'DER', 'ABA', 'IZQ'];
  function num(v) { return String(+(+v).toFixed(2)).replace('.', ','); }
  function hoyTxt() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function datosPieza(c) {
    var hz = c.l, vt = c.a, lados = [hz, vt, hz, vt];
    var puntas = PUNTA_COD.filter(function (x, i) { return c.forma.esq[i]; });
    var bordes = BORDE_COD.map(function (x, i) { return c.forma.bordes[i] ? x + ' ' + num(lados[i]) : ''; }).filter(Boolean);
    return { puntas: puntas.join(' / ') || '-', bordes: bordes.join(' / ') || '-' };
  }
  // Dibujo con caracteres (largo horizontal, a favor de la veta):  / \ = punta redondeada,  × = filo matado
  function dibujoTexto(c) {
    var f = c.forma, hz = c.l, vt = c.a;
    var W = Math.max(4, Math.min(16, Math.round(16 * hz / Math.max(hz, vt)))), H = Math.max(1, Math.min(7, Math.round(16 * vt / Math.max(hz, vt) / 2)));
    var esq = [f.esq[0] ? '/' : '┌', f.esq[1] ? '\\' : '┐', f.esq[2] ? '/' : '┘', f.esq[3] ? '\\' : '└'];
    var hor = function (i) { return new Array(W + 1).join(f.bordes[i] ? '×' : '─'); };
    var lin = [esq[0] + hor(0) + esq[1]];
    for (var i = 0; i < H; i++) lin.push((f.bordes[3] ? '×' : '│') + new Array(W + 1).join(' ') + (f.bordes[1] ? '×' : '│'));
    lin.push(esq[3] + hor(2) + esq[2]);
    return lin.join('\n');
  }
  var REFS = ['Referencias: la pieza se mira con el largo horizontal, a favor de la veta (como en el dibujo).',
    'ARR = arriba · ABA = abajo · IZQ = izquierda · DER = derecha. Ej: ARR-IZQ = punta de arriba a la izquierda; ABA 120 = borde de abajo (lado de 120 cm).',
    'En el dibujo: / o \\ en una esquina = punta redondeada · × en un borde = filo matado.'];
  function bajar(blob, nombre) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nombre;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }

  // CSV: separado por ";" y con coma decimal, como lo espera Excel en Argentina
  // Un texto que empieza con = + - @ Excel lo tomaría como fórmula: se le pone un ' adelante (el link lo puede armar cualquiera)
  function celda(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t\r]/.test(v) && !/^[+\-]?[\d\s()\-]*$/.test(v)) v = "'" + v; return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  document.getElementById('csv').onclick = function () {
    var filas = CABECERA.concat(CABECERA.length ? [[]] : [], [['Material', 'Cantidad', 'Ancho (cm)', 'Largo (cm)', 'Puntas redondas', 'Filo matado']]);
    cortes.forEach(function (c) { var d = datosPieza(c); filas.push([c.nombre, num(c.cant), num(c.a), num(c.l), d.puntas, d.bordes]); });
    filas.push([]); REFS.slice(0, 2).forEach(function (r) { filas.push([r]); });
    bajar(new Blob(['﻿' + filas.map(function (f) { return f.map(celda).join(';'); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }), nombreArchivo('csv'));
  };

  // Excel: la librería se carga recién cuando se toca el botón
  function cargarXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    return new Promise(function (ok, mal) {
      var s = document.createElement('script');
      s.src = 'lib/xlsx-js-style.min.js'; s.onload = function () { ok(window.XLSX); }; s.onerror = mal;
      document.head.appendChild(s);
    });
  }
  document.getElementById('excel').onclick = function () {
    var btn = this, txt = btn.textContent;
    btn.disabled = true; btn.textContent = 'Preparando…';
    cargarXLSX().then(function (X) {
      var borde = { style: 'thin', color: { rgb: 'CFC3B2' } }, bordes = { top: borde, bottom: borde, left: borde, right: borde };
      var arriba = CABECERA.concat(CABECERA.length ? [[]] : []), ini = arriba.length;
      var filas = arriba.concat([['Material', 'Cantidad', 'Ancho (cm)', 'Largo (cm)', 'Puntas redondas', 'Filo matado', 'Dibujo']]);
      var alturas = arriba.map(function () { return { hpt: 18 }; }).concat([{ hpt: 20 }]);
      cortes.forEach(function (c) {
        var d = datosPieza(c), dib = dibujoTexto(c);
        filas.push([c.nombre, +c.cant, +c.a, +c.l, d.puntas, d.bordes, dib]);
        alturas.push({ hpt: dib.split('\n').length * 15 + 6 });
      });
      filas.push([]); REFS.forEach(function (r) { filas.push([r]); });
      var ws = X.utils.aoa_to_sheet(filas);
      CABECERA.forEach(function (f, i) {
        var a = ws[X.utils.encode_cell({ r: i, c: 0 })], b = ws[X.utils.encode_cell({ r: i, c: 1 })];
        if (a) a.s = { font: { bold: true } };
        if (b) { b.t = 's'; b.s = { font: { bold: true, sz: 12 } }; }
      });
      for (var r = 0; r <= cortes.length; r++) for (var k = 0; k < 7; k++) {
        var ref = X.utils.encode_cell({ r: r + ini, c: k }), cel = ws[ref]; if (!cel) continue;
        cel.s = r === 0
          ? { font: { bold: true, color: { rgb: 'FFFFFF' } }, fill: { fgColor: { rgb: 'D2000A' } }, alignment: { vertical: 'center', wrapText: true }, border: bordes }
          : { alignment: { vertical: 'center', wrapText: true }, border: bordes };
        if (r && k === 6) cel.s.font = { name: 'Consolas', sz: 11 };
        if (r && k >= 1 && k <= 3) cel.s.alignment.horizontal = 'center';
      }
      ws['!cols'] = [{ wch: 26 }, { wch: 10 }, { wch: 11 }, { wch: 11 }, { wch: 38 }, { wch: 26 }, { wch: 22 }];
      ws['!rows'] = alturas;
      var wb = X.utils.book_new();
      X.utils.book_append_sheet(wb, ws, 'Cortes');
      X.writeFile(wb, nombreArchivo('xlsx'));
    }).catch(function () { alert('No se pudo armar el Excel. Probá con "Descargar CSV".'); })
      .then(function () { btn.disabled = false; btn.textContent = txt; });
  };
  if (!cortes.length) document.querySelector('.botones-dibujo').hidden = true;
});
