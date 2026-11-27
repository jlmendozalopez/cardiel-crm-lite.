/* Cotización en PDF con el formato de CARDIEL (carta, una o más páginas). Usa jsPDF incluido en vendor/.
   Columnas: IT · CANTIDAD · No. DE PARTE · DESCRIPCIÓN · MATERIALES · MANO DE OBRA · TOTAL.
   Opcional: hoja de fotos de las piezas (se elige en la cotización). */
(function (CRM) {
  "use strict";
  const u = CRM.u, db = CRM.db;
  const MARINO = [15, 39, 71], ROJO = [195, 27, 27], GRIS = [107, 114, 128], LINEA = [150, 156, 166];
  const COL = { it: [14, 22], cant: [22, 35], np: [35, 66], desc: [66, 140], mat: [140, 158], mo: [158, 174], tot: [174, 202] };
  const DIVS = [COL.cant[0], COL.np[0], COL.desc[0], COL.mat[0], COL.mo[0], COL.tot[0]];
  const ALTO_FILA = 4.6, MIN_FILAS = 14;

  /* Número de parte que ve el cliente, según lo que eligió en su ficha (solo CARDIEL, solo fabricante o ambos). */
  function numeroParte(l, cot) {
    const p = l.id_producto ? db.producto(l.id_producto) : null;
    if (!p) return l.numero_parte_documento || "";
    const modo = (db.cliente(cot.id_cliente) || {}).codigo_cotizacion || "cardiel";
    const fab = p.numero_parte_fabricante || l.numero_parte_documento || "";
    if (modo === "fabricante") return fab || p.no_parte_cardiel || "";
    if (modo === "ambos") return [p.no_parte_cardiel, fab].filter(Boolean).join(" / ");
    return p.no_parte_cardiel || fab;
  }

  /* ── Importe con letra ── */
  const UNI = ["", "UN", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE", "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE", "DIECIOCHO", "DIECINUEVE", "VEINTE",
    "VEINTIUN", "VEINTIDÓS", "VEINTITRÉS", "VEINTICUATRO", "VEINTICINCO", "VEINTISÉIS", "VEINTISIETE", "VEINTIOCHO", "VEINTINUEVE"];
  const DEC = ["", "", "", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA"];
  const CEN = ["", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS", "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS"];
  function cientos(n) {
    if (n === 100) return "CIEN";
    const c = Math.floor(n / 100), r = n % 100;
    const dec = r < 30 ? UNI[r] : DEC[Math.floor(r / 10)] + (r % 10 ? " Y " + UNI[r % 10] : "");
    return [CEN[c], dec].filter(Boolean).join(" ");
  }
  function letras(n) {
    if (n === 0) return "CERO";
    const mill = Math.floor(n / 1e6), miles = Math.floor((n % 1e6) / 1000), resto = n % 1000;
    return [mill ? (mill === 1 ? "UN MILLÓN" : letras(mill) + " MILLONES") : "", miles ? (miles === 1 ? "MIL" : cientos(miles) + " MIL") : "", resto ? cientos(resto) : ""].filter(Boolean).join(" ");
  }
  function conLetra(v, moneda) {
    const ent = Math.floor(Math.round(v * 100) / 100), cent = Math.round((v - ent) * 100);
    const usd = moneda === "USD";
    return `(${letras(ent)} ${usd ? (ent === 1 ? "DÓLAR" : "DÓLARES") : ent === 1 ? "PESO" : "PESOS"} ${String(cent).padStart(2, "0")}/100 ${usd ? "USD" : "M.N."})`.replace(/\s+/g, " ");
  }

  function encabezado(doc, cot, cfg) {
    const L = window.CARDIEL_LOGO;
    if (L) doc.addImage(L.src, "PNG", 14, 11, 64, 64 * L.h / L.w);
    const cx = 160;
    doc.setFont("times", "bold"); doc.setFontSize(13.5);
    const razon = doc.splitTextToSize(cfg.razon_social || "", 80);
    razon.forEach((t, i) => doc.text(t, cx, 15 + i * 5.2, { align: "center" }));
    let y = 15 + razon.length * 5.2;
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.6);
    doc.text(cfg.direccion_1 || "", cx, y, { align: "center" }); y += 3.4;
    doc.setFontSize(7); doc.text(cfg.direccion_2 || "", cx, y, { align: "center" }); y += 3.6;
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6); doc.text(cfg.rfc || "", cx, y, { align: "center" }); y += 3.3;
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.text(cfg.telefono || "", cx, y, { align: "center" });
  }

  function barraColumnas(doc, y) {
    doc.setDrawColor(...MARINO); doc.setLineWidth(0.25); doc.setLineDashPattern([1.2, 0.8], 0);
    doc.rect(14, y, 188, 10);
    DIVS.forEach((x) => doc.line(x, y, x, y + 10));
    doc.setLineDashPattern([], 0);
    doc.setFont("helvetica", "bold"); doc.setTextColor(0);
    const c = (r, t, tam) => {
      doc.setFontSize(tam);
      const ls = String(t).split("\n");
      ls.forEach((x, i) => doc.text(x, (r[0] + r[1]) / 2, y + 6.3 + (i - (ls.length - 1) / 2) * 3, { align: "center" }));
    };
    c(COL.it, "IT", 8); c(COL.cant, "CANTIDAD", 6.6); c(COL.np, "No. DE PARTE", 7.4); c(COL.desc, "DESCRIPCIÓN Y DETALLE DE ACTIVIDADES", 7.6);
    c(COL.mat, "MATERIALES", 6.4); c(COL.mo, "MANO DE\nOBRA", 6.4); c(COL.tot, "TOTAL POR\nACTIVIDAD", 6.8);
    return y + 13;
  }

  function cuadricula(doc, y, alto) {
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.15);
    doc.rect(14, y, 188, alto);
    DIVS.forEach((x) => doc.line(x, y, x, y + alto));
  }

  function generar(cot, lineas, fotos) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: "mm", format: "letter" });
    const cfg = db.config();
    const cli = db.cliente(cot.id_cliente) || {};
    const iva = cfg.iva ?? 0.16;
    const usd = cot.moneda === "USD";

    encabezado(doc, cot, cfg);

    /* Folio */
    doc.setFillColor(...MARINO); doc.roundedRect(150, 40.5, 52, 7, 1.2, 1.2, "F");
    doc.setTextColor(255); doc.setFont("helvetica", "bold"); doc.setFontSize(8);
    doc.text(`COTIZACIÓN  ${cot.id_cotizacion}`, 176, 45.2, { align: "center" });
    doc.setTextColor(0);

    /* Cliente / fecha */
    let y = 52;
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.6);
    doc.text((cli.nombre_cliente || "").toUpperCase(), 14, y);
    doc.setFontSize(6.8);
    doc.text(`NO DE PROVEEDOR: ${cot.no_proveedor_cliente ?? cli.no_proveedor ?? ""}`, 14, y + 3.4);
    doc.text(`BASE: ${cot.base || ""}`, 14, y + 6.8);
    doc.text(`${cfg.lugar_emision || ""} a ${u.fFechaLarga(cot.fecha)}`, 202, y, { align: "right" });
    doc.text(`At'n: ${cot.atencion || ""}`, 202, y + 7.5, { align: "right" });

    y += 13;
    doc.setFontSize(6.9);
    const apertura = doc.splitTextToSize(cfg.texto_apertura || "", 188);
    doc.text(apertura, 14, y); y += apertura.length * 3.2 + 2.5;

    /* Recuadro de la unidad */
    const ux = 133, uw = 69, ul = 25, uh = 3.9;
    const filasU = [["UNIDAD TIPO", cot.unidad_tipo || "REFACCION"], ["MARCA", cot.unidad_marca], ["NO. ECO", cot.no_economico], ["NO. SERIE.", cot.no_serie], ["PLACAS", cot.placas]];
    doc.setDrawColor(...LINEA); doc.setLineWidth(0.15);
    filasU.forEach((f, i) => {
      const yy = y + i * uh;
      doc.rect(ux, yy, ul, uh); doc.rect(ux + ul, yy, uw - ul, uh);
      doc.setFont("helvetica", "bold"); doc.setFontSize(5.8); doc.text(f[0], ux + ul / 2, yy + 2.8, { align: "center" });
      doc.setFont("helvetica", i === 0 ? "bold" : "normal"); doc.setFontSize(6.2); doc.text(String(f[1] ?? ""), ux + ul + (uw - ul) / 2, yy + 2.8, { align: "center" });
    });
    if (usd) { doc.setFont("helvetica", "bold"); doc.setFontSize(7.4); doc.setTextColor(...ROJO); doc.text("PRECIOS EN DÓLARES AMERICANOS (USD)", 14, y + 3); doc.setTextColor(0); }
    y += filasU.length * uh + 4;

    /* Partidas (con salto de página si hace falta) */
    const filas = [];
    filas.push({ titulo: (cot.unidad_tipo || "REFACCION").toUpperCase() });
    lineas.forEach((l, i) => {
      doc.setFont("helvetica", "bold"); doc.setFontSize(6.6);
      const partes = doc.splitTextToSize((l.descripcion_documento || "").toUpperCase(), COL.desc[1] - COL.desc[0] - 3);
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.2);
      const np = doc.splitTextToSize(numeroParte(l, cot), COL.np[1] - COL.np[0] - 2.4);
      filas.push({ it: i + 1, l, partes, np, alto: Math.max(ALTO_FILA, Math.max(partes.length, np.length) * 2.9 + 1.7) });
    });
    while (filas.length < MIN_FILAS) filas.push({});

    const subtotal = u.suma(lineas, (l) => l.subtotal);
    const ivaMonto = Math.round(subtotal * iva * 100) / 100;
    const pieAlto = 96; // totales + importe con letra + leyendas + firma
    y = barraColumnas(doc, y);
    let yTabla = y;
    const cerrarTabla = (hasta) => cuadricula(doc, yTabla, hasta - yTabla);

    for (const f of filas) {
      const alto = f.alto || ALTO_FILA;
      /* Renglones vacíos de relleno: solo si caben sin mandar los totales a otra hoja. */
      if (!f.l && !f.titulo && y + alto + pieAlto > 279.4 - 12) continue;
      if (y + alto > 279.4 - 18 - (f === filas[filas.length - 1] ? pieAlto : 0) && f.l) {
        cerrarTabla(y); pie(doc, cot);
        doc.addPage(); encabezado(doc, cot, cfg); y = barraColumnas(doc, 44); yTabla = y;
      }
      doc.setDrawColor(...LINEA); doc.setLineWidth(0.15); doc.line(14, y + alto, 202, y + alto);
      if (f.titulo) { doc.setFont("helvetica", "bold"); doc.setFontSize(5.8); doc.text(f.titulo, (COL.desc[0] + COL.desc[1]) / 2, y + 3.2, { align: "center" }); }
      if (f.l) {
        const yb = y + 3.3;
        doc.setFont("helvetica", "bold"); doc.setFontSize(6.6);
        doc.text(String(f.it), (COL.it[0] + COL.it[1]) / 2, yb, { align: "center" });
        doc.text(u.num(f.l.cantidad), (COL.cant[0] + COL.cant[1]) / 2, yb, { align: "center" });
        doc.text(f.partes, COL.desc[0] + 1.5, yb);
        doc.setFont("helvetica", "normal"); doc.setFontSize(6.2);
        if (f.np.length) doc.text(f.np, (COL.np[0] + COL.np[1]) / 2, yb, { align: "center" });
        doc.setFontSize(6.6);
        doc.text(fmt(f.l.materiales ?? f.l.precio_unitario), COL.mat[1] - 1.5, yb, { align: "right" });
        if (Number(f.l.mano_obra)) doc.text(fmt(f.l.mano_obra), COL.mo[1] - 1.5, yb, { align: "right" });
        doc.setFont("helvetica", "bolditalic");
        doc.text(fmt(f.l.subtotal), COL.tot[1] - 1.5, yb, { align: "right" });
      }
      y += alto;
    }
    if (y + pieAlto > 279.4 - 12) { cerrarTabla(y); pie(doc, cot); doc.addPage(); encabezado(doc, cot, cfg); y = 44; yTabla = y; }
    /* Totales */
    const total = subtotal + ivaMonto;
    const tot = [["SUBTOTAL", subtotal, false], [`I.V.A. ${Math.round(iva * 100)}%`, ivaMonto, false], [usd ? "TOTAL USD" : "TOTAL", total, true]];
    const yTot = y;
    tot.forEach((t) => {
      doc.setDrawColor(...LINEA); doc.line(COL.mat[0], y + 5.6, 202, y + 5.6);
      doc.setFont("helvetica", "bolditalic"); doc.setFontSize(t[2] ? 9 : 7.4);
      doc.text(t[0], COL.mo[1] - 1.5, y + 4.2, { align: "right" });
      doc.setFontSize(t[2] ? 11 : 8);
      doc.text(fmt(t[1]), COL.tot[1] - 1.5, y + 4.2, { align: "right" });
      y += 5.6;
    });
    cerrarTabla(yTot);
    doc.setDrawColor(...LINEA); doc.rect(COL.mat[0], yTot, 202 - COL.mat[0], 5.6 * 3);
    doc.line(COL.tot[0], yTot, COL.tot[0], y);
    /* Importe con letra */
    doc.setFont("helvetica", "bold"); doc.setFontSize(6.6);
    doc.text(doc.splitTextToSize(`IMPORTE CON LETRA: ${conLetra(total, cot.moneda)}`, COL.mat[0] - 18), 16, yTot + 4.2);

    /* Leyendas */
    y += 5;
    doc.setFont("helvetica", "bold"); doc.setFontSize(5.9); doc.setTextColor(0);
    doc.text(doc.splitTextToSize(cfg.leyenda_imss || "", 150), 40, y); y += 9;
    doc.setFontSize(6.6); doc.text(cfg.leyenda_precios || "", 108, y, { align: "center" }); y += 4;
    doc.setFontSize(8.6); doc.text(cfg.leyenda_iva || "", 108, y, { align: "center" }); y += 7;
    doc.setFont("helvetica", "bolditalic"); doc.setFontSize(7); doc.text("ASPECTOS COMERCIALES", 108, y, { align: "center" }); y += 4.4;
    const ac = [["TIEMPO DE ENTREGA:", cot.tiempo_entrega, ROJO, "bold"], ["CONDICIONES DE PAGO:", cot.condiciones_pago, [0, 0, 0], "bold"],
      ["FORMA DE PAGO:", cot.forma_pago, [0, 0, 0], "normal"], ["VIGENCIA DE COTIZACIÓN:", cot.vigencia, [0, 0, 0], "normal"]];
    if (usd) ac.push(["MONEDA:", `Dólares americanos (USD). Tipo de cambio de referencia: ${db.tipoCambio()}`, [0, 0, 0], "normal"]);
    ac.forEach((a) => {
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.6); doc.setTextColor(0); doc.text(a[0], 40, y);
      doc.setFont("helvetica", a[3]); doc.setTextColor(...a[2]);
      const v = doc.splitTextToSize(String(a[1] || ""), 84); doc.text(v, 118, y); y += Math.max(3.4, v.length * 3);
    });
    doc.setTextColor(0); y += 3;
    doc.setFont("helvetica", "normal"); doc.setFontSize(6.6); doc.text(cfg.cierre || "", 108, y, { align: "center" }); y += 7;
    doc.setFont("helvetica", "bold"); doc.text("ATENTAMENTE", 108, y, { align: "center" }); y += 7;
    [cot.elaboro, cot.autorizo, cfg.firma_area, ...(cfg.firma_telefonos || []).map((t) => "TEL: " + t)].filter(Boolean).forEach((t) => {
      doc.text(String(t), 108, y, { align: "center" }); y += 3.1;
    });
    pie(doc, cot);
    if (fotos) anexoFotos(doc, cot, cfg, lineas, fotos);
    return doc;
  }

  /* Hoja de fotos: una ficha por partida con su número de parte. */
  function anexoFotos(doc, cot, cfg, lineas, fotos) {
    const conFoto = lineas.map((l, i) => ({ l, i, f: fotos[i] })).filter((x) => x.l.id_producto);
    if (!conFoto.length) return;
    const W = 59, H = 66, G = 5.5;
    let k = 0, y0 = 0;
    const nuevaHoja = () => {
      doc.addPage(); encabezado(doc, cot, cfg);
      doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(...MARINO);
      doc.text(`ANEXO FOTOGRÁFICO · COTIZACIÓN ${cot.id_cotizacion}`, 14, 46); doc.setTextColor(0);
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.4); doc.setTextColor(...GRIS);
      doc.text("Imágenes de referencia de las piezas cotizadas.", 14, 50); doc.setTextColor(0);
      y0 = 55;
    };
    nuevaHoja();
    for (const x of conFoto) {
      if (k && k % 9 === 0) { pie(doc, cot); nuevaHoja(); }
      const pos = k % 9, cx = 14 + (pos % 3) * (W + G), cy = y0 + Math.floor(pos / 3) * (H + G);
      doc.setDrawColor(...LINEA); doc.setLineWidth(0.2); doc.roundedRect(cx, cy, W, H, 1.5, 1.5);
      const caja = { x: cx + 2.5, y: cy + 2.5, w: W - 5, h: 40 };
      if (x.f) {
        const r = Math.min(caja.w / x.f.w, caja.h / x.f.h);
        const w = x.f.w * r, h = x.f.h * r;
        try { doc.addImage(x.f.data, "JPEG", caja.x + (caja.w - w) / 2, caja.y + (caja.h - h) / 2, w, h); } catch (e) { /* imagen no compatible */ }
      } else {
        doc.setFillColor(243, 245, 249); doc.rect(caja.x, caja.y, caja.w, caja.h, "F");
        doc.setFont("helvetica", "normal"); doc.setFontSize(6.4); doc.setTextColor(...GRIS);
        doc.text("Foto no disponible", caja.x + caja.w / 2, caja.y + caja.h / 2, { align: "center" }); doc.setTextColor(0);
      }
      doc.setFont("helvetica", "bold"); doc.setFontSize(6.6);
      doc.text(`IT ${x.i + 1} · ${numeroParte(x.l, cot) || "S/N"}`, cx + 2.5, cy + 47.5);
      doc.setFont("helvetica", "normal"); doc.setFontSize(6.2);
      doc.text(doc.splitTextToSize((x.l.descripcion_documento || "").toUpperCase(), W - 5).slice(0, 4), cx + 2.5, cy + 51.5);
      k++;
    }
    pie(doc, cot);
  }

  function pie(doc, cot) {
    const n = doc.getNumberOfPages();
    doc.setDrawColor(...MARINO); doc.setLineWidth(0.3); doc.line(14, 268, 202, 268);
    doc.setFont("helvetica", "normal"); doc.setFontSize(6); doc.setTextColor(...GRIS);
    doc.text(`${cot.id_cotizacion} · ${db.nombreCliente(cot.id_cliente)}`, 14, 272);
    doc.text(`Página ${n}`, 202, 272, { align: "right" });
    doc.setTextColor(0);
  }

  const fmt = (v) => (v === null || v === undefined || v === "" ? "" : Number(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

  /* Foto de la pieza como JPEG: primero la aprobada, luego la que subió CARDIEL, luego la de internet (si el sitio lo permite). */
  function fuenteFoto(p) {
    const imgs = u.ordenar(db.por("imagenes", "id_producto", p.id_producto), (x) => (x.aprobada ? 0 : 1) * 100 + (x.consecutivo || 9));
    return [p.foto_aprobada, p.foto, ...imgs.map((x) => x.datos || x.url_imagen)].filter(Boolean);
  }
  function cargarImagen(src) {
    return new Promise((ok) => {
      const img = new Image();
      const listo = (v) => { clearTimeout(t); ok(v); };
      const t = setTimeout(() => listo(null), 5000);
      if (!/^data:|^blob:/.test(src)) img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const k = Math.min(1, 700 / Math.max(img.width, img.height));
          const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
          listo({ data: c.toDataURL("image/jpeg", 0.85), w: c.width, h: c.height });
        } catch (e) { listo(null); }
      };
      img.onerror = () => listo(null);
      img.src = src;
    });
  }
  async function fotosDe(lineas) {
    return Promise.all(lineas.map(async (l) => {
      const p = l.id_producto ? db.producto(l.id_producto) : null;
      if (!p) return null;
      for (const src of fuenteFoto(p)) { const r = await cargarImagen(src); if (r) return r; }
      return null;
    }));
  }

  CRM.pdf = {
    numeroParte,
    conLetra,
    async cotizacion(cot, accion = "descargar", mensaje) {
      if (!window.jspdf) { u.aviso("No se cargó el generador de PDF (vendor/jspdf.umd.min.js).", "error"); return; }
      const ventana = accion === "ver" ? window.open("", "_blank") : null;
      const lineas = db.lineasCot(cot.id_cotizacion);
      let fotos = null;
      if (cot.mostrar_fotos) { u.aviso("Preparando las fotos del PDF…", "info"); fotos = await fotosDe(lineas); }
      const doc = generar(cot, lineas, fotos);
      const nombre = `${cot.id_cotizacion}_${u.compacto(db.nombreCliente(cot.id_cliente)).slice(0, 24)}.pdf`;
      if (accion === "ver") { const url = doc.output("bloburl"); if (ventana) ventana.location.href = url; else window.open(url, "_blank"); }
      else u.entregar(nombre, doc.output("blob"), mensaje || `PDF de ${cot.id_cotizacion} descargado.`);
      if (fotos && fotos.some((f, i) => !f && lineas[i].id_producto)) u.aviso("Algunas piezas no tienen foto propia; sube la foto aprobada desde su ficha del catálogo.", "info");
      return nombre;
    },
  };
})(window.CRM);
