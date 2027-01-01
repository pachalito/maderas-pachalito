// Maderas Pachalito — página de inicio: placas, maderas y categorías
document.addEventListener('DOMContentLoaded', function () {
  var P = window.PACHALITO, C = P.C, D = window.DIBUJOS, $ = function (id) { return document.getElementById(id); };
  var CATEGORIAS = ['Machimbres', 'Chapas y perfiles', 'Molduras', 'Decks y revestimientos', 'Aislantes', 'Protectores y barnices', 'Clavos y fijaciones', 'Herrajes y soportes', 'Muebles'];
  function slug(s) { return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-'); }
  function ir(c, p) { return 'productos.html#c=' + encodeURIComponent(c) + (p ? '&p=' + encodeURIComponent(p) : ''); }

  $('placas').innerHTML = D.PLACAS.map(function (p) {
    return '<a href="' + ir('Placas y tableros', p) + '"><span class="dib" id="canto-' + slug(p) + '">' + D.canto(p) + '</span><b>' + p + '</b><small data-cuenta="' + p + '">&nbsp;</small></a>';
  }).join('');
  $('maderas').innerHTML = D.MADERAS.map(function (p) {
    return '<a href="' + ir('Maderas', p) + '"><span class="dib">' + D.madera(p) + '</span><b>' + p + '</b><small data-cuenta="' + p + '">&nbsp;</small></a>';
  }).join('');
  $('categorias').innerHTML = CATEGORIAS.map(function (c) {
    var varias = P.CAT_CON_FOTOS_DE_PRODUCTOS.indexOf(c) >= 0;
    return '<a href="' + ir(c) + '"><span class="foto' + (varias ? ' varias' : '') + '" id="foto-' + slug(c) + '">' +
      (varias ? '' : D.categoria(c) || '<img src="img/cat-' + slug(c) + '.jpg" alt="" loading="lazy" data-si-falla="quitar">') +
      '</span><b>' + c + '</b><small data-cuenta="' + c + '">&nbsp;</small></a>';
  }).join('') + '<a class="ver-todo" href="productos.html">Ver todos los productos</a>';

  $('buscar-inicio').addEventListener('submit', function (e) {
    e.preventDefault(); location.href = 'productos.html#q=' + encodeURIComponent($('q').value);
  });

  // Cantidades, espesores y fotos: salen del catálogo. Si no carga, la página se ve igual, sin los números.
  function pagina(desde) {
    return fetch(C.supabaseUrl + '/rest/v1/catalogo?select=codigo,nombre,categoria,producto,espesor,foto,imagen&order=codigo.asc&limit=1000&offset=' + desde, { headers: { apikey: C.supabaseKey } })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { return d.length < 1000 ? d : pagina(desde + 1000).then(function (m) { return d.concat(m); }); });
  }
  function cuenta(k, n) {
    document.querySelectorAll('[data-cuenta="' + k + '"]').forEach(function (el) { if (n) el.textContent = n + (n === 1 ? ' producto' : ' productos'); });
  }
  pagina(0).then(function (d) {
    d = d.filter(function (r) { return !/^ADIC-/i.test(r.codigo); });
    CATEGORIAS.forEach(function (c) {
      var filas = d.filter(function (r) { return r.categoria === c; }), caja = $('foto-' + slug(c));
      cuenta(c, filas.length);
      if (caja.classList.contains('varias')) caja.innerHTML = P.mosaico(filas, 3);
    });
    D.PLACAS.forEach(function (p) {
      var filas = d.filter(function (r) { return r.categoria === 'Placas y tableros' && r.producto === p; });
      var esp = filas.map(function (r) { return r.espesor; }).filter(function (e, i, t) { return e && t.indexOf(e) === i; });
      cuenta(p, filas.length);
      if (esp.length) $('canto-' + slug(p)).innerHTML = D.canto(p, esp);
    });
    // Igual que en Productos: buñas, cuñas y chanfles van aparte, y Saligna suma los listones saligna
    var norm = function (s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
    var maderas = d.filter(function (r) { return r.categoria === 'Maderas' && !/\b(bunas?|cunas?|chanfles?)\b/.test(norm(r.producto) + ' ' + norm(r.nombre)); });
    D.MADERAS.forEach(function (p) {
      cuenta(p, maderas.filter(function (r) { return r.producto === p || (p === 'Saligna' && /saligna/i.test(r.nombre)); }).length);
    });
  }).catch(function () {});
});
