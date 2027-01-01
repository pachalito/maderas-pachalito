// Maderas Pachalito — dibujos del diseño nuevo (techo, tablero cortado, cantos de placas, maderas)
// Un lugar de la página con data-dibujar="techo" (o tablero, machimbre, chapas, mueble, canto:MDF, madera:Viga) se completa solo.
(function () {
  var TINTA = '#2A2118', PINO = '#E9BF85', ANILLO = '#C98F4C', cuenta = 0;
  function azar(semilla) { return function () { return (semilla = (semilla * 16807) % 2147483647) / 2147483647; }; }

  // Punta de una madera, con los anillos del tronco
  function punta(x, y, w, h, color, paso) {
    var id = 'dib' + (++cuenta), r = azar(cuenta * 7919 + 13), c = color || {}, a = '';
    var cx = x + w * (r() * 1.1 - 0.05), cy = y + h * (r() < 0.5 ? 1.25 + r() : -0.25 - r());
    paso = paso || 7;
    for (var q = paso; q < w * 1.4 + h * 2; q += paso * (0.75 + r() * 0.6)) {
      a += '<ellipse cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" rx="' + (q * 1.15).toFixed(1) + '" ry="' + q.toFixed(1) + '" fill="none" stroke="' + (c.anillo || ANILLO) + '" stroke-width="' + (1 + r() * 1.4).toFixed(1) + '" opacity=".6"/>';
    }
    var caja = 'x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '"';
    return '<clipPath id="' + id + '"><rect ' + caja + ' rx="1.5"/></clipPath><g clip-path="url(#' + id + ')"><rect ' + caja + ' fill="' + (c.fondo || PINO) + '"/>' + a + '</g>';
  }
  function svg(caja, dentro) { return '<svg viewBox="' + caja + '" aria-hidden="true" focusable="false">' + dentro + '</svg>'; }

  // ---------- Secciones de Maderas: [ancho, alto] en pulgadas, todas a la misma escala ----------
  var DURA = { fondo: '#B5764A', anillo: '#7C4423' };
  var MADERAS = {
    'Viga': [3, 10], 'Cabio': [2, 5], 'Columna': [4, 4, DURA], 'Listón': [2, 2], 'Tablón': [10, 2], 'Tabla': [8, 1],
    'Saligna': [6, 1, { fondo: '#D99A78', anillo: '#A8593A' }], 'Cenefa': [8, 1, { fondo: '#F6E6C6', anillo: '#CDB184' }]
  };
  function madera(nombre) {
    var m = MADERAS[nombre]; if (!m) return '';
    var w = m[0] * 12.5, h = m[1] * 12.5;
    return svg('0 0 130 ' + (h + 4), punta(2, 2, w, h, m[2]) + '<rect x="2" y="2" width="' + w + '" height="' + h + '" rx="1.5" fill="none" stroke="' + TINTA + '" stroke-width="2"/>');
  }

  // ---------- Cantos de las placas, con sus espesores a escala (1 mm = 1,9) ----------
  var ESPESORES = {
    'MDF': ['3 mm', '5,5 mm', '9 mm', '12 mm', '15 mm', '18 mm'], 'Melamina': ['3 mm', '12 mm', '15 mm', '18 mm', '25 mm', '30 mm'],
    'Fenólico': ['9 mm', '12 mm', '18 mm'], 'Tablero': ['17 mm', '20 mm', '22 mm', '30 mm', '32 mm', '40 mm'],
    'Terciado': ['3 mm'], 'Chapadur': ['3 mm']
  };
  function mm(e) { return parseFloat(String(e).replace(',', '.')) || 0; }
  function canto(tipo, espesores) {
    var y = 2, s = '', r = azar(77);
    (espesores && espesores.length ? espesores : ESPESORES[tipo] || []).slice().sort(function (a, b) { return mm(a) - mm(b); }).forEach(function (e) {
      var h = mm(e) * 1.9, alto = Math.max(h, 21), y0 = y + (alto - h) / 2, i, n;
      var franja = function (yy, hh, color) { return '<rect y="' + yy.toFixed(1) + '" width="108" height="' + hh.toFixed(1) + '" fill="' + color + '"/>'; };
      if (tipo === 'Fenólico' || tipo === 'Terciado') {
        n = Math.max(3, Math.round(h / 3.6) | 1);
        for (i = 0; i < n; i++) s += franja(y0 + i * h / n, h / n + 0.2, i % 2 ? '#A8703A' : '#EBC893');
      } else if (tipo === 'Tablero') {
        for (i = 0; i < 4; i++) s += punta(i * 27, y0, 26.4, h, null, 5);
      } else if (tipo === 'Melamina') {
        s += franja(y0, h, '#C9A675');
        for (i = 0; i < h * 2.2 && h > 9; i++) s += '<rect x="' + (r() * 103).toFixed(1) + '" y="' + (y0 + 3 + r() * (h - 8)).toFixed(1) + '" width="' + (3 + i % 4) + '" height="1.8" fill="#8A5A2B"/>';
        s += franja(y0, Math.min(2.6, h / 3), '#fff') + franja(y0 + h - Math.min(2.6, h / 3), Math.min(2.6, h / 3), '#fff');
      } else s += franja(y0, h, tipo === 'Chapadur' ? '#8F5530' : '#C69A66');
      s += '<text x="118" y="' + (y + alto / 2 + 5.5) + '" font-weight="500" font-size="16" fill="#fff">' + String(e).replace(/[<&]/g, '') + '</text>';
      y += alto + 7;
    });
    return svg('0 0 180 ' + y, s);
  }

  // ---------- Tablero de pino entero (1,30 x 3,66 m) con una pieza de 60 x 120 cm ----------
  function tablero() {
    var k = 1.8, W = 366 * k, H = 130 * k, pw = 120 * k, ph = 60 * k, l = '', i, j, alto = H / 13;
    for (i = 0; i < 13; i++) for (j = -1; j < 5; j++) {
      var x = j * 170 + (i * 61) % 170, y = i * alto;
      l += '<rect x="' + x + '" y="' + y + '" width="170" height="' + alto + '" fill="' + ['#EFCB95', '#E9BF85', '#F3D6A8', '#E4B677'][(i * 3 + j * 5 + 20) % 4] + '"/>' +
        '<path d="M' + (x + 8) + ' ' + (y + 6) + 'q70 ' + ((i % 3) * 3 - 3) + ' 150 2M' + (x + 20) + ' ' + (y + 12) + 'q60 -3 120 0" stroke="' + ANILLO + '" fill="none" opacity=".55"/>';
    }
    var px = W - pw, X = px + 26, Y = 14, r = 26;
    var forma = 'M' + (X + r) + ' ' + Y + 'H' + (X + pw - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (X + pw) + ' ' + (Y + r) + 'V' + (Y + ph) + 'H' + X + 'V' + (Y + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (X + r) + ' ' + Y + 'Z';
    var raya = function (x1, y1, x2, y2) { return '<path d="M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2 + '" stroke="#fff" stroke-width="2"/><circle cx="' + x1 + '" cy="' + y1 + '" r="4" fill="#fff"/><circle cx="' + x2 + '" cy="' + y2 + '" r="4" fill="#fff"/>'; };
    var txt = function (x, y, t, an) { return '<text class="dib-titulo" x="' + x + '" y="' + y + '" text-anchor="' + an + '" font-size="26" fill="#fff">' + t + '</text>'; };
    return svg('-4 -26 ' + (W + 128) + ' ' + (H + 92),
      '<defs><clipPath id="dib-tb"><path d="M0 0H' + px + 'V' + ph + 'H' + W + 'V' + H + 'H0Z"/></clipPath><clipPath id="dib-pz"><path d="' + forma + '"/></clipPath></defs>' +
      '<g transform="translate(0 60)"><g clip-path="url(#dib-tb)">' + l + '</g><path d="M' + px + ' ' + ph + 'V' + H + 'M0 ' + ph + 'H' + px + '" stroke="' + TINTA + '" stroke-width="2" stroke-dasharray="9 7"/>' +
      '<rect x="' + px + '" y="0" width="' + pw + '" height="' + ph + '" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="6 6" opacity=".6"/></g>' +
      '<g clip-path="url(#dib-pz)"><g transform="translate(' + (X - px) + ' ' + Y + ')">' + l + '</g></g><path d="' + forma + '" fill="none" stroke="#D2000A" stroke-width="5"/>' +
      raya(X, Y - 16, X + pw / 2 - 48, Y - 16).replace(/<circle[^>]*\/>$/, '') + raya(X + pw, Y - 16, X + pw / 2 + 48, Y - 16).replace(/<circle[^>]*\/>$/, '') + txt(X + pw / 2, Y - 8, '120 cm', 'middle') +
      raya(X + pw + 16, Y, X + pw + 16, Y + ph) + txt(X + pw + 26, Y + ph / 2 + 8, '60 cm', 'start'));
  }

  // ---------- Techo abierto por capas ----------
  function techo() {
    var s = '', l, i, x, y;
    var M = function (dy) { return 'matrix(.86,.2,-.42,.62,205,' + (60 + dy) + ')'; };
    var pieza = function (dy, x, y, w, h, color, mas) { return '<g transform="' + M(dy) + '"><rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" fill="' + color + '"/>' + (mas || '') + '</g>'; };
    var capa = function (dy, x, w, fondo, dib, borde) { s += pieza(dy + 9, x, 0, w, 400, borde) + pieza(dy, x, 0, w, 400, fondo, dib); };
    for (i = 0; i < 9; i++) s += pieza(26, i * 72, -10, 20, 430, '#8A5A2B') + pieza(0, i * 72, -10, 20, 430, PINO);
    for (l = '', y = 25; y < 400; y += 25) l += '<path d="M165 ' + y + 'H596" stroke="#A8703A" stroke-width="2"/>';
    capa(-12, 165, 431, '#F0CF9C', l, '#A8703A');
    for (l = '', y = 12; y < 400; y += 20) for (x = 325; x < 450; x += 20) l += '<circle cx="' + x + '" cy="' + y + '" r="5.5" fill="#fff"/>';
    capa(-28, 310, 286, '#C9D2D6', l, '#8D979B');
    for (l = '', x = 452; x < 596; x += 18) l += '<rect x="' + x + '" width="8" height="400" fill="#5B6468"/>';
    capa(-46, 450, 146, '#7D878B', l, TINTA);
    [[82, 0, 112, 395, 'Cabios'], [235, -12, 240, 425, 'Machimbre'], [380, -28, 368, 455, 'Aislación'], [520, -46, 490, 478, 'Chapa']].forEach(function (e) {
      var px = 205 + 0.86 * e[0] - 0.42 * 392, py = 60 + e[1] + 0.2 * e[0] + 0.62 * 392;
      s += '<path d="M' + px + ' ' + py + 'L' + e[2] + ' ' + e[3] + '" stroke="#fff" stroke-width="2.5"/><circle cx="' + px + '" cy="' + py + '" r="5" fill="#fff"/>' +
        '<text class="dib-titulo" x="' + e[2] + '" y="' + (e[3] + 24) + '" text-anchor="middle" font-size="27" fill="#fff">' + e[4] + '</text>';
    });
    return svg('20 30 710 480', s);
  }

  // ---------- Categorías que todavía no tienen foto ----------
  function machimbre() {
    return svg('0 0 240 120', [0, 1].map(function (i) {
      return '<path transform="translate(' + (i * 101 + 12) + ' 38)" d="M0 0H100V15H112V29H100V44H0V30H11V14H0Z" fill="' + (i ? PINO : '#DDAA68') + '" stroke="' + TINTA + '" stroke-width="2.5"/>';
    }).join(''));
  }
  function chapas() {
    return svg('0 0 240 120', ['#8D979B', TINTA, '#D2000A'].map(function (color, i) {
      var d = '';
      for (var x = 0; x <= 230; x += 2) d += (x ? 'L' : 'M') + (x + 5) + ' ' + (28 + i * 32 + 11 * Math.sin(x / 230 * Math.PI * 12)).toFixed(1);
      return '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="7" stroke-linecap="round"/>';
    }).join(''));
  }
  function mueble() {
    return svg('0 0 240 150', '<g fill="' + PINO + '" stroke="' + TINTA + '" stroke-width="3"><rect x="62" y="6" width="116" height="132"/><path d="M62 38H178M120 38V138M62 112H178" fill="none"/><path d="M70 138v8M170 138v8"/><circle cx="112" cy="76" r="3" fill="' + TINTA + '"/><circle cx="128" cy="76" r="3" fill="' + TINTA + '"/></g>');
  }

  // Qué dibujo usa cada categoría sin foto. Cuando haya foto, sacarla de acá y subir img/cat-....jpg
  var DE_CATEGORIA = { 'Machimbres': machimbre, 'Chapas y perfiles': chapas, 'Muebles': mueble };
  var TODOS = { techo: techo, tablero: tablero, canto: canto, madera: madera };

  window.DIBUJOS = {
    canto: canto, madera: madera, MADERAS: Object.keys(MADERAS), PLACAS: Object.keys(ESPESORES),
    categoria: function (c) { return DE_CATEGORIA[c] ? DE_CATEGORIA[c]() : ''; }
  };
  document.addEventListener('DOMContentLoaded', function () {
    document.querySelectorAll('[data-dibujar]').forEach(function (el) {
      var p = el.getAttribute('data-dibujar').split(':');
      if (TODOS[p[0]]) el.innerHTML = TODOS[p[0]](p[1]);
    });
  });
})();
