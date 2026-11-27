/* Catálogo: productos por línea (cada vendedor ve primero la suya), números de parte y equivalencias, aplicación
   (camión / motor), foto aprobada, existencia, glosario regional, evidencia e historial. */
(function (CRM) {
  "use strict";
  const u = CRM.u, db = CRM.db, I = CRM.icono;
  CRM.vistas = CRM.vistas || {};
  const filtros = { q: "", seg: "", comp: "", pagina: 1, linea: null, bajas: false };

  CRM.vistas.catalogo = {
    render(cont, params) {
      if (params[0]) return ficha(cont, params[0]);
      lista(cont);
    },
  };

  const lineaUsuario = () => CRM.usuario().linea || "";

  function lista(cont) {
    /* Al cambiar de usuario, el catálogo vuelve a abrir en su línea. */
    const quien = CRM.usuario().id_usuario;
    if (filtros.linea === null || filtros.usuario !== quien) { filtros.linea = lineaUsuario(); filtros.usuario = quien; filtros.seg = ""; filtros.pagina = 1; }
    const segs = db.cat("segmentos").filter((s) => !filtros.linea || db.t.productos.some((p) => p.segmento_origen === s && db.linea(p) === filtros.linea));
    const enLinea = db.t.productos.filter((p) => (!filtros.linea || db.linea(p) === filtros.linea));
    const prods = enLinea.filter((p) => (filtros.bajas ? p.activo === false : p.activo !== false));
    const bajas = enLinea.filter((p) => p.activo === false).length;
    const editar = CRM.puede("editar_catalogo");
    cont.innerHTML = `
      <div class="encabezado"><div class="titulos"><h1>Catálogo${filtros.linea ? ` · ${u.esc(filtros.linea)}` : ""}</h1><p>${filtros.linea ? `Estás viendo solo <b>${u.esc(filtros.linea)}</b>${filtros.linea === lineaUsuario() ? " (tu línea)" : ""}: ${enLinea.filter((p) => p.activo !== false).length} piezas. Toca «Todo el catálogo» para ver las demás.` : "Lo que el Cerebro sabe de cada pieza. Entre más completa la ficha, mejor identifica."}</p></div>
        <div class="acciones"><button class="btn btn-sec" id="btn-glosario" title="Cómo le dicen a las piezas en otras zonas">${I("ubicacion", 16)}Glosario regional</button><button class="btn btn-sec" id="btn-excel" title="Descarga en Excel lo que estás viendo">${I("descargar", 16)}Excel</button>${editar ? `<button class="btn btn-pri" id="btn-nuevo">${I("mas", 16)}Nuevo producto</button>` : ""}</div></div>
      <div class="segmentado segmentado-lineas" role="tablist" aria-label="Línea de negocio">
        ${["", ...db.LINEAS].map((l) => `<button data-linea="${u.esc(l)}" class="${filtros.linea === l ? "activo" : ""}">${l ? `${I(l.startsWith("Diésel") ? "camion" : "remolque", 15)}${u.esc(l)}${l === lineaUsuario() ? " · mi línea" : ""}` : "Todo el catálogo"}</button>`).join("")}
      </div>
      <div class="rejilla r-4 mt-16">${segs.map((s) => { const ps = prods.filter((p) => p.segmento_origen === s); const pc = u.suma(ps, (p) => db.completitud(p).pct) / (ps.length || 1);
        return `<button class="tarjeta kpi" data-seg="${u.esc(s)}" style="text-align:left;cursor:pointer;border-color:${filtros.seg === s ? "var(--azul)" : "var(--borde)"}"><div class="kpi-ico ${filtros.seg === s ? "" : "marino"}">${I(s.includes("tracto") ? "camion" : s.includes("Dolly") ? "remolque" : s.includes("Plataforma") ? "capas" : "catalogo", 20)}</div><div style="flex:1"><small>${u.esc(s)}</small><b>${ps.length}</b><div class="mini-prog mt-8"><div class="progreso"><i style="width:${pc * 100}%"></i></div><span>${Math.round(pc * 100)}%</span></div></div></button>`; }).join("")}</div>
      <div class="tarjeta mt-16">
        <div class="filtros">
          <div class="busqueda">${I("buscar", 16)}<input class="entrada" id="f-q" placeholder="Descripción, código, número de fabricante, marca, camión, motor…" value="${u.esc(filtros.q)}"></div>
          <select class="entrada" id="f-seg">${u.opciones(segs, filtros.seg, "Todos los segmentos")}</select>
          <select class="entrada" id="f-comp">${u.opciones([{ v: "baja", t: "Ficha incompleta (menos de 50%)" }, { v: "sinnp", t: "Sin número de fabricante" }, { v: "sinfoto", t: "Sin foto aprobada" }, { v: "sinprecio", t: "Sin precio vigente" }, { v: "sinexist", t: "Sin existencia" }], filtros.comp, "Cualquier ficha")}</select>
          ${bajas || filtros.bajas ? `<label class="check-linea"><input type="checkbox" id="f-bajas" ${filtros.bajas ? "checked" : ""}> Ver descontinuados (${bajas})</label>` : ""}
          <span class="tenue" id="f-conteo" style="margin-left:auto;font-size:12.5px"></span>
        </div>
        <div id="zona"></div>
      </div>`;
    let actuales = [];
    const pintar = () => {
      const n = u.norm(filtros.q), cmp = u.compacto(filtros.q);
      let ps = prods.filter((p) => {
        if (filtros.seg && p.segmento_origen !== filtros.seg) return false;
        if (filtros.comp === "baja" && db.completitud(p).pct >= 0.5) return false;
        if (filtros.comp === "sinnp" && p.numero_parte_fabricante) return false;
        if (filtros.comp === "sinfoto" && p.foto_aprobada) return false;
        if (filtros.comp === "sinprecio" && db.precioVigente(p.id_producto).precio !== null) return false;
        if (filtros.comp === "sinexist" && p.existencia !== 0) return false;
        if (!n) return true;
        const eq = db.por("numeros_parte", "id_producto", p.id_producto).map((x) => x.numero_parte).join(" ");
        const gl = db.glosarioDe(p.id_producto).map((g) => g.termino).join(" ");
        return u.norm([p.descripcion_original, p.no_parte_cardiel, p.numero_parte_fabricante, p.marca_comercial, p.fabricante, eq, gl, (p.camiones || []).join(" "), (p.motores || []).join(" "), p.tipo_aplicacion].join(" ")).includes(n) || (cmp.length >= 3 && u.compacto(eq + p.no_parte_cardiel + " " + p.numero_parte_fabricante).includes(cmp));
      });
      u.$("#f-conteo").textContent = `${ps.length} productos`;
      actuales = ps;
      const pg = u.paginar(ps, filtros.pagina, 25);
      u.$("#zona").innerHTML = ps.length ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Código CARDIEL</th><th>Descripción</th><th>Fabricante · No. parte</th><th>Aplicación</th><th class="num">Precio vigente</th><th class="num">Existencia</th><th>Ficha</th></tr></thead><tbody>
        ${pg.filas.map((p) => { const c = db.completitud(p); const v = db.precioVigente(p.id_producto); const apl = [...(p.motores || []), ...(p.camiones || [])]; return `<tr class="clic" data-id="${p.id_producto}">
          <td class="principal-celda nowrap">${u.esc(p.no_parte_cardiel || "—")}</td>
          <td style="max-width:320px"><span class="principal-celda">${u.esc(p.descripcion_original)}</span><div class="sec">${u.esc(p.segmento_origen || "")}${p.tipo_aplicacion ? " · " + u.esc(p.tipo_aplicacion) : ""}</div></td>
          <td>${p.numero_parte_fabricante ? `${u.esc(p.fabricante || p.marca_comercial || "")}<div class="sec mono">${u.esc(p.numero_parte_fabricante)}</div>` : `<span class="insignia rojo">Falta</span>`}</td>
          <td style="max-width:180px">${apl.length ? apl.slice(0, 3).map((x) => `<span class="insignia borde">${u.esc(x)}</span>`).join(" ") + (apl.length > 3 ? ` <span class="sec">+${apl.length - 3}</span>` : "") : `<span class="tenue">—</span>`}</td>
          <td class="num">${v.precio !== null ? u.mxn(v.precio) : `<span class="insignia ${db.ESTADO_PRECIO[v.estado].c}">${db.ESTADO_PRECIO[v.estado].t}</span>`}${v.estado === "por_vencer" ? `<div class="sec txt-ambar">vence ${u.fFecha(v.hasta).replace(/ \d{4}$/, "")}</div>` : ""}</td>
          <td class="num">${p.existencia === null || p.existencia === undefined ? `<span class="tenue">—</span>` : p.existencia > 0 ? u.num(p.existencia) : `<span class="txt-ambar">0</span>`}</td>
          <td><div class="mini-prog"><div class="progreso"><i style="width:${c.pct * 100}%;background:${c.pct >= 0.67 ? "var(--verde)" : c.pct >= 0.5 ? "var(--azul)" : "var(--rojo)"}"></i></div><span>${Math.round(c.pct * 100)}%</span></div></td></tr>`; }).join("")}
      </tbody></table></div>${u.htmlPaginas(pg, ps.length)}` : `<div class="vacio">${I("catalogo", 28)}No hay productos con esos filtros.</div>`;
      u.$$("tr[data-id]").forEach((tr) => tr.addEventListener("click", () => CRM.ir("catalogo/" + tr.dataset.id)));
      u.$$("[data-pag]").forEach((b) => b.addEventListener("click", () => { filtros.pagina = +b.dataset.pag; pintar(); }));
    };
    u.$("#f-q").addEventListener("input", u.debounce((e) => { filtros.q = e.target.value; filtros.pagina = 1; pintar(); }, 120));
    u.$("#f-seg").addEventListener("change", (e) => { filtros.seg = e.target.value; filtros.pagina = 1; lista(cont); });
    u.$("#f-comp").addEventListener("change", (e) => { filtros.comp = e.target.value; filtros.pagina = 1; pintar(); });
    const fb = u.$("#f-bajas"); if (fb) fb.addEventListener("change", (e) => { filtros.bajas = e.target.checked; filtros.pagina = 1; lista(cont); });
    u.$$("[data-linea]").forEach((b) => b.addEventListener("click", () => { filtros.linea = b.dataset.linea; filtros.seg = ""; filtros.pagina = 1; lista(cont); }));
    u.$$("[data-seg]").forEach((b) => b.addEventListener("click", () => { filtros.seg = filtros.seg === b.dataset.seg ? "" : b.dataset.seg; filtros.pagina = 1; lista(cont); }));
    if (editar) u.$("#btn-nuevo").addEventListener("click", () => formProducto(null, (p) => CRM.ir("catalogo/" + p.id_producto)));
    u.$("#btn-glosario").addEventListener("click", () => glosario(null, () => lista(cont)));
    u.$("#btn-excel").addEventListener("click", () => CRM.excel({
      archivo: `CARDIEL_catalogo_${u.hoyISO()}.xlsx`, hoja: "Catálogo", titulo: "Catálogo CARDIEL",
      subtitulo: [`${actuales.length} productos`, filtros.linea, filtros.seg, filtros.q && `búsqueda «${filtros.q}»`, `generado ${u.fFecha(u.hoyISO())}`].filter(Boolean).join(" · "),
      columnas: [{ t: "Código CARDIEL", w: 16 }, { t: "Descripción", w: 46 }, { t: "Línea", w: 18 }, { t: "Segmento", w: 24 }, { t: "Fabricante", w: 20 }, { t: "No. parte fabricante", w: 20 }, { t: "Equivalencias", w: 30 },
        { t: "Camión / motor", w: 30 }, { t: "Precio vigente", w: 14, tipo: "mxn" }, { t: "Existencia", w: 11, tipo: "num" }, { t: "Veces cotizado", w: 13, tipo: "num", total: true }, { t: "Ficha completa", w: 13 }],
      filas: actuales.map((p) => [p.no_parte_cardiel, p.descripcion_original, db.linea(p), p.segmento_origen, p.fabricante || p.marca_comercial, p.numero_parte_fabricante,
        db.por("numeros_parte", "id_producto", p.id_producto).filter((x) => x.tipo_numero !== "CODIGO_CARDIEL").map((x) => x.numero_parte).join(", "),
        [...(p.camiones || []), ...(p.motores || [])].join(", "), db.precioVigente(p.id_producto).precio, p.existencia ?? null,
        db.por("detalle_cotizacion", "id_producto", p.id_producto).length, `${Math.round(db.completitud(p).pct * 100)}%`]),
    }));
    pintar();
  }

  function ficha(cont, id) {
    const p = db.producto(id);
    if (!p) { cont.innerHTML = `<div class="tarjeta vacio">${I("alerta", 28)}No existe el producto. <a href="#/catalogo">Volver</a></div>`; return; }
    const comp = db.completitud(p);
    const nps = db.por("numeros_parte", "id_producto", id);
    const obs = db.por("observaciones", "id_producto", id);
    const imgs = u.ordenar(db.por("imagenes", "id_producto", id), (x) => x.consecutivo || 9);
    const docs = db.t.documentos.filter((d) => d.estado === "validado" && (d.productos || []).includes(id));
    const a = db.antecedentes(id);
    const otros = db.t.productos.filter((x) => x.id_producto !== id && x.no_parte_cardiel && x.no_parte_cardiel === p.no_parte_cardiel);
    const ev = CRM.cerebro.consultar(p.no_parte_cardiel || p.descripcion_original).candidatos.find((c) => c.producto.no_parte_cardiel === p.no_parte_cardiel);
    const v = db.precioVigente(id), est = db.ESTADO_PRECIO[v.estado];
    const verCostos = CRM.puede("ver_costos"), editar = CRM.puede("editar_catalogo");
    const gl = db.glosarioDe(id);
    const fotoPrincipal = p.foto_aprobada || p.foto || (imgs[0] && imgs[0].url_imagen);
    const fotos = [
      ...(p.foto ? [{ src: p.foto, fuente: "CARDIEL", clave: "foto" }] : []),
      ...imgs.filter((im) => im.url_imagen || im.datos).map((im) => ({ src: im.datos || im.url_imagen, fuente: im.fuente_imagen || "Internet", clave: im.id_imagen, pagina: im.url_pagina, desc: im.descripcion_imagen })),
    ];

    cont.innerHTML = `
      <div class="migas"><a href="#/catalogo">Catálogo</a>${I("chev-der", 13)}<span>${u.esc(p.no_parte_cardiel || p.id_producto)}</span></div>
      ${p.activo === false ? `<div class="advertencia">${I("alerta", 16)}<span>Pieza descontinuada: no aparece en el Cerebro ni en las cotizaciones.${editar ? ` <button class="btn btn-texto btn-s" id="btn-reactivar">Reactivar</button>` : ""}</span></div>` : ""}
      <div class="tarjeta">
        <div class="ficha-cab"><div class="grande" style="background:var(--superficie-2);color:var(--gris-400);border:1px solid var(--borde)">${fotoPrincipal ? `${I("catalogo", 28)}<img src="${u.esc(fotoPrincipal)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0">` : I("catalogo", 28)}</div>
          <div class="tit"><h1>${u.esc(p.descripcion_original)}</h1>
            <div class="meta"><span>${I("etiqueta", 15)}CARDIEL ${u.esc(p.no_parte_cardiel || "—")}</span>${p.numero_parte_fabricante ? `<span>${I("numeral", 15)}${u.esc(p.fabricante || p.marca_comercial || "")} ${u.esc(p.numero_parte_fabricante)}</span>` : ""}<span>${I(db.linea(p).startsWith("Diésel") ? "camion" : "remolque", 15)}${u.esc(db.linea(p))}</span><span>${I("capas", 15)}${u.esc(p.segmento_origen || "")}</span>${p.tipo_refaccion ? `<span>${I("escudo", 15)}${u.esc(p.tipo_refaccion)}</span>` : ""}${otros.length ? `<span>También en: ${otros.map((o) => `<a href="#/catalogo/${o.id_producto}">${u.esc(o.segmento_origen)}</a>`).join(", ")}</span>` : ""}</div></div>
          <div class="acciones">${editar ? `<button class="btn btn-sec" id="btn-editar">${I("editar", 16)}Editar</button>` : ""}<button class="btn btn-sec" id="btn-preguntar">${I("cerebro", 16)}Probar en el Cerebro</button>${p.activo !== false ? `<button class="btn btn-pri" id="btn-cot">${I("cotizacion", 16)}Cotizar</button>` : ""}</div></div>
        <div class="datos-ficha">
          <div><small>Precio vigente</small><b>${v.precio !== null ? u.mxn(v.precio) : "—"}</b><div style="font-size:11px"><span class="insignia ${est.c}">${est.t}</span>${v.hasta ? ` <span class="tenue">hasta ${u.fFecha(v.hasta)}</span>` : ""}${v.promo ? ` <span class="insignia azul">−${v.promo} %</span>` : ""}</div></div>
          <div><small>Existencia</small><b>${p.existencia === null || p.existencia === undefined ? "Sin dato" : u.num(p.existencia) + " pz"}</b><div class="tenue" style="font-size:11px">${p.existencia_fecha ? "Actualizada " + u.relativo(p.existencia_fecha) : ""}${editar ? ` <button class="enlace" id="btn-existencia">Actualizar</button>` : ""}</div></div>
          ${verCostos ? `<div><small>Costo de referencia</small><b>${p.costo_referencia_mxn_2026 ? u.mxn(p.costo_referencia_mxn_2026) : "—"}</b><div class="tenue" style="font-size:11px">Interno</div></div>` : ""}
          <div><small>Veces cotizado</small><b>${a.vecesCotizado}</b><div class="tenue" style="font-size:11px">${a.vecesGanado} ganadas</div></div>
          <div><small>Completitud de la ficha</small><b>${Math.round(comp.pct * 100)}%</b></div>
        </div>
      </div>
      <div class="rejilla r-2-1 mt-16">
        <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Número original y equivalencias</h3>${editar ? `<button class="btn btn-sec btn-s" id="btn-np">${I("mas", 15)}Agregar</button>` : ""}</div>
            ${nps.length ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Tipo</th><th>Marca</th><th>Número</th><th>Confianza</th><th>Fuente</th></tr></thead><tbody>${nps.map((n) => `<tr><td><span class="insignia ${n.tipo_numero === "CODIGO_CARDIEL" ? "marino" : n.tipo_numero === "FABRICANTE" ? "azul" : ""}">${u.esc(TIPO_NUM[n.tipo_numero] || (n.tipo_numero || "").replace(/_/g, " ").toLowerCase())}</span></td><td>${u.esc(n.marca || "—")}</td><td class="principal-celda mono">${u.esc(n.numero_parte)}</td><td>${conf(n.nivel_confianza)}</td><td>${fuenteLink(n.fuente_id, n.url)}</td></tr>`).join("")}</tbody></table></div>` : `<div class="vacio">Sin números registrados.</div>`}</div>
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Aplicación</h3><span class="sub">camión, motor y para qué es</span></div><div class="tarjeta-cuerpo">
            <dl class="dl">
              <dt>Para qué es</dt><dd>${u.esc(p.tipo_aplicacion || "—")}</dd>
              <dt>Camiones</dt><dd>${(p.camiones || []).length ? p.camiones.map((x) => `<span class="insignia borde">${u.esc(x)}</span>`).join(" ") : "—"}</dd>
              <dt>Motores</dt><dd>${(p.motores || []).length ? p.motores.map((x) => `<span class="insignia borde">${u.esc(x)}</span>`).join(" ") : "—"}</dd>
              ${p.aplicacion ? `<dt>Detalle</dt><dd style="font-weight:500">${u.esc(p.aplicacion)}</dd>` : ""}
            </dl>
            ${!(p.camiones || []).length && !(p.motores || []).length && editar ? `<p class="tenue mt-8" style="font-size:12px">Agrega camión y motor en «Editar» para que el Cerebro la encuentre con «filtros para DD15».</p>` : ""}</div></div>
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Datos técnicos observados</h3>${editar ? `<button class="btn btn-sec btn-s" id="btn-obs">${I("mas", 15)}Agregar</button>` : ""}</div>
            ${p.especificaciones || p.descripcion_tecnica ? `<div class="tarjeta-cuerpo"><dl class="dl">${p.descripcion_tecnica ? `<dt>Descripción técnica</dt><dd>${u.esc(p.descripcion_tecnica)}</dd>` : ""}${p.especificaciones ? `<dt>Especificaciones</dt><dd style="font-weight:500">${u.esc(p.especificaciones)}</dd>` : ""}</dl></div>` : ""}
            ${obs.length ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Dato</th><th>Valor</th><th>Texto original</th><th>Fuente</th><th>Confianza</th></tr></thead><tbody>${obs.map((o) => `<tr><td>${u.esc(o.tipo_dato.replace(/_/g, " "))}</td><td class="principal-celda">${u.esc(o.valor)}${o.unidad ? " " + u.esc(o.unidad) : ""}</td><td class="sec">${u.esc(o.texto_original || "")}</td><td>${fuenteLink(o.fuente_id)}<div class="sec">${u.esc(o.ubicacion_fuente || "")}</div></td><td>${conf(o.nivel_confianza)}</td></tr>`).join("")}</tbody></table></div>` : !p.especificaciones ? `<div class="vacio">Sin datos técnicos. Agrégalos o sube el documento en Documentos.</div>` : ""}</div>
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Historial comercial</h3><span class="sub">${verCostos ? "cotizaciones y compras" : "cotizaciones"}</span></div>
            ${a.lineas.length || (verCostos && a.compras.length) ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Fecha</th><th>Movimiento</th><th>Cliente${verCostos ? " / proveedor" : ""}</th><th class="num">Cant.</th><th class="num">Precio${verCostos ? " / costo" : ""}</th><th>Estado</th></tr></thead><tbody>
              ${u.ordenar([...a.lineas.map((l) => ({ f: l.cot.fecha, h: `<td class="nowrap">${u.fFecha(l.cot.fecha)}</td><td><a href="#/cotizaciones/${l.id_cotizacion}">${l.id_cotizacion}</a><div class="sec">Cotización</div></td><td>${u.esc(db.nombreCliente(l.cot.id_cliente))}</td><td class="num">${u.num(l.cantidad)}</td><td class="num">${u.mxn(l.precio_unitario)}</td><td><span class="insignia etapa-${l.cot.etapa}">${db.etapa(l.cot.etapa).t}</span></td>` })),
                ...(verCostos ? a.compras : []).map((l) => ({ f: l.oc.fecha, h: `<td class="nowrap">${u.fFecha(l.oc.fecha)}</td><td>${l.id_compra}<div class="sec">Compra</div></td><td>${u.esc(db.nombreProveedor(l.oc.id_proveedor))}</td><td class="num">${u.num(l.cantidad)}</td><td class="num">${u.mxn(l.costo_unitario)}</td><td><span class="insignia">${u.esc(l.oc.motivo_compra || "")}</span></td>` }))], (x) => x.f, true).slice(0, 25).map((x) => `<tr>${x.h}</tr>`).join("")}
            </tbody></table></div>` : `<div class="vacio">Todavía no se ha cotizado.</div>`}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Fotos</h3>${editar ? `<button class="btn btn-sec btn-s" id="btn-foto">${I("imagen", 15)}Subir foto</button><input type="file" id="in-foto" accept="image/*" hidden>` : ""}</div><div class="tarjeta-cuerpo">
            ${fotos.length ? `<div class="galeria">${fotos.slice(0, 9).map((f) => { const ap = p.foto_aprobada && p.foto_aprobada === f.src; return `<div class="foto${ap ? " aprobada" : ""}" title="${u.esc(f.desc || "")}">${I("imagen", 22)}<img src="${u.esc(f.src)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" style="position:absolute;inset:0"><small>${ap ? "✓ Aprobada" : u.esc(f.fuente)}</small>${editar && !ap ? `<button type="button" class="aprobar" data-aprobar="${u.esc(f.clave)}" title="Usar como foto aprobada (la que se usa en cotizaciones y publicaciones)">${I("check", 13)}Aprobar</button>` : ""}</div>`; }).join("")}</div>
            <p class="tenue mt-8" style="font-size:11.5px">La foto <b>aprobada</b> es la que sale en el PDF, en el Cerebro y la que usa Marketing. Las de internet son enlaces; si no cargan, sube la foto real.</p>` : `<div class="vacio" style="padding:16px">${I("imagen", 26)}Sin fotos.</div>`}</div></div>
          <div class="tarjeta"><div class="tarjeta-cab"><h3>También le dicen</h3><button class="btn btn-sec btn-s" id="btn-gl">${I("mas", 15)}Agregar</button></div><div class="tarjeta-cuerpo">
            ${gl.length ? `<ul class="lista-seg">${gl.map((g) => `<li><span class="avatar s" style="background:var(--verde-50);color:var(--verde)">${I("ubicacion", 14)}</span><div class="info"><b>${u.esc(g.termino)}</b><span>${u.esc(g.region || "Sin zona")}${g.capturado_por ? " · " + u.esc(g.capturado_por) : ""}</span></div></li>`).join("")}</ul>`
              : `<p class="tenue" style="font-size:12.5px">¿En otra zona le dicen distinto? Agrégalo y el Cerebro lo entenderá.</p>`}</div></div>
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Qué le falta a la ficha</h3></div><div class="tarjeta-cuerpo">
            <div class="progreso" style="margin-bottom:14px"><i style="width:${comp.pct * 100}%"></i></div>
            <ul class="checklist">${comp.items.map((x) => `<li class="${x.ok ? "ok" : "falta"}">${I(x.ok ? "check-circulo" : "x-circulo", 17)}${u.esc(x.t)}</li>`).join("")}</ul>
            <a class="btn btn-sec btn-s mt-16" href="#/documentos">${I("subir", 15)}Subir evidencia</a></div></div>
          <div class="tarjeta"><div class="tarjeta-cab"><h3>Evidencia que usa el Cerebro</h3></div><div class="tarjeta-cuerpo">
            ${ev && ev.evidencia.length ? `<ul class="evidencia">${ev.evidencia.map((e) => `<li>${I(e.origen === "CARDIEL" ? "base" : "documentos", 14)}<div>${e.url ? `<a href="${u.esc(e.url)}" target="_blank" rel="noopener">${u.esc(e.nombre)}</a>` : u.esc(e.nombre)}<small>${u.esc(e.origen)} ${u.esc(e.ubicacion || "")} ${e.que ? "· " + u.esc(e.que) : ""}</small></div></li>`).join("")}</ul>` : `<p class="tenue">Sin evidencia registrada.</p>`}
            ${docs.length ? `<p class="mt-8" style="font-size:12px">${docs.length} documento(s) validado(s) ligados.</p>` : ""}</div></div>
        </div>
      </div>`;

    const repintar = () => ficha(cont, id);
    if (editar) {
      u.$("#btn-editar").addEventListener("click", () => formProducto(p, repintar));
      u.$("#btn-np").addEventListener("click", () => formNumero(p, repintar));
      u.$("#btn-obs").addEventListener("click", () => formObservacion(p, repintar));
      u.$("#btn-existencia").addEventListener("click", () => formExistencia(p, repintar));
      u.$("#btn-foto").addEventListener("click", () => u.$("#in-foto").click());
      u.$("#in-foto").addEventListener("change", async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const nombre = `${p.id_producto}_${p.no_parte_cardiel || ""}_${Date.now()}.${(f.name.split(".").pop() || "jpg").toLowerCase()}`.replace(/[^A-Za-z0-9._-]/g, "_");
          const r = await db.subirArchivo(f, nombre);
          p.foto = r.ruta || r.datos; p.num_imagenes = (p.num_imagenes || 0) + 1;
          p.foto_aprobada = p.foto; p.foto_aprobada_por = CRM.usuario().nombre;
          db.guardar("productos"); u.aviso("Foto agregada y marcada como aprobada"); repintar();
        } catch (err) { u.aviso(err.message, "error"); }
      });
      u.$$("[data-aprobar]").forEach((b) => b.addEventListener("click", () => {
        const f = fotos.find((x) => x.clave === b.dataset.aprobar); if (!f) return;
        p.foto_aprobada = f.src; p.foto_aprobada_por = CRM.usuario().nombre;
        db.t.imagenes.forEach((im) => { if (im.id_producto === id) im.aprobada = im.id_imagen === f.clave; });
        db.guardar("productos", "imagenes"); u.aviso("Foto aprobada: es la que se usa en cotizaciones y publicaciones"); repintar();
      }));
      const br = u.$("#btn-reactivar"); if (br) br.addEventListener("click", () => { p.activo = true; db.guardar("productos"); u.aviso("Pieza reactivada"); repintar(); });
    }
    u.$("#btn-gl").addEventListener("click", () => glosario(p, repintar));
    u.$("#btn-preguntar").addEventListener("click", () => CRM.preguntar(p.descripcion_original));
    const bc = u.$("#btn-cot"); if (bc) bc.addEventListener("click", () => { sessionStorage.setItem("cardiel_precot", JSON.stringify({ productos: [id] })); CRM.ir("cotizaciones/nueva"); });
  }

  const TIPO_NUM = { CODIGO_CARDIEL: "código CARDIEL", FABRICANTE: "original (fabricante)", FABRICANTE_ALTERNO: "fabricante alterno", EQUIVALENCIA: "equivalente" };
  const conf = (c) => c ? `<span class="insignia ${c === "Alta" ? "verde" : c === "Media" ? "ambar" : "rojo"}">${u.esc(c)}</span>` : "—";
  function fuenteLink(id, url) {
    const f = id ? db.fuente(id) : null;
    const href = url || (f && f.url_publica);
    const nom = f ? f.nombre_fuente : id || "—";
    return href ? `<a href="${u.esc(href)}" target="_blank" rel="noopener">${u.esc(nom)}</a>` : `<span>${u.esc(nom)}</span>`;
  }

  const lista2 = (s) => String(s || "").split(/[,;]+/).map((x) => x.trim()).filter(Boolean);

  function formProducto(p, alGuardar) {
    const e = p || { segmento_origen: db.cat("segmentos")[0], linea: lineaUsuario() || db.LINEAS[0] };
    const verCostos = CRM.puede("ver_costos");
    u.modal({ titulo: p ? "Editar producto" : "Nuevo producto", ancho: 700,
      cuerpo: `<div class="campos">
        <div class="campo c-4"><label>Código CARDIEL <span class="req">*</span></label><input name="no_parte_cardiel" value="${u.esc(e.no_parte_cardiel || "")}"></div>
        <div class="campo c-8"><label>Descripción (como la usa CARDIEL) <span class="req">*</span></label><input name="descripcion_original" value="${u.esc(e.descripcion_original || "")}"></div>
        <div class="campo"><label>Línea</label><select name="linea" data-nativo>${u.opciones(db.LINEAS, db.linea(e))}</select></div>
        <div class="campo"><label>Segmento</label><input name="segmento_origen" list="dl-seg" data-cat="segmentos" value="${u.esc(e.segmento_origen || "")}"><datalist id="dl-seg">${db.cat("segmentos").map((s) => `<option value="${u.esc(s)}">`).join("")}</datalist></div>
        <div class="campo"><label>Marca comercial</label><input name="marca_comercial" value="${u.esc(e.marca_comercial || "")}"></div>
        <div class="campo"><label>Fabricante</label><input name="fabricante" value="${u.esc(e.fabricante || "")}"></div>
        <div class="campo"><label>No. de parte original (fabricante)</label><input name="numero_parte_fabricante" value="${u.esc(e.numero_parte_fabricante || "")}"></div>
        <div class="campo"><label>Tipo de refacción</label><select name="tipo_refaccion" data-nativo>${u.opciones(["Original", "Genérica", "Equivalente"], e.tipo_refaccion, "Sin dato")}</select></div>
        <div class="campo"><label>Para qué es</label><input name="tipo_aplicacion" list="dl-tapl" value="${u.esc(e.tipo_aplicacion || "")}" placeholder="Aire, aceite, combustible…"><datalist id="dl-tapl">${[...new Set(db.t.productos.map((x) => x.tipo_aplicacion).filter(Boolean))].map((t) => `<option value="${u.esc(t)}">`).join("")}</datalist></div>
        <div class="campo"><label>Existencia (piezas)</label><input type="number" min="0" name="existencia" value="${e.existencia ?? ""}" placeholder="Sin dato"></div>
        <div class="campo"><label>Camiones (separa con coma)</label><input name="camiones" value="${u.esc((e.camiones || []).join(", "))}" placeholder="Cascadia, Kenworth T680"></div>
        <div class="campo"><label>Motores (separa con coma)</label><input name="motores" value="${u.esc((e.motores || []).join(", "))}" placeholder="DD15, ISX, PX8"></div>
        <div class="campo c-12"><label>Aplicación (detalle)</label><input name="aplicacion" value="${u.esc(e.aplicacion || "")}" placeholder="Ej. Freightliner Cascadia 2018–2023 · Detroit DD15"></div>
        <div class="campo c-12"><label>Especificaciones</label><textarea name="especificaciones" rows="3">${u.esc(e.especificaciones || "")}</textarea></div>
        ${verCostos ? `<div class="campo"><label>Costo de referencia (MXN)</label><input type="number" step="0.01" name="costo_referencia_mxn_2026" value="${e.costo_referencia_mxn_2026 ?? ""}"></div>` : ""}
        <div class="campo c-12"><p class="tenue" style="font-size:12px">${I("info", 13)} El precio se captura en <b>Precios</b> (solo Dirección).</p></div>
      </div>`,
      acciones: [...(p && p.activo !== false ? [{ texto: "Dar de baja (descontinuada)", clase: "btn-texto", fn: async () => {
        if (!(await u.confirmar("Dar de baja", "La pieza deja de aparecer en el Cerebro y en las cotizaciones nuevas. Su historial se conserva y la puedes reactivar.", "Dar de baja"))) return false;
        p.activo = false; p.baja_en = u.hoyISO(); db.guardar("productos"); u.aviso("Pieza dada de baja"); CRM.ir("catalogo");
      } }] : []), { texto: "Cancelar" }, { texto: "Guardar producto", clase: "btn-pri", icono: "check", fn: (m) => {
        const f = u.leerForm(m);
        if (!f.no_parte_cardiel || !f.descripcion_original) { u.aviso("Código y descripción son obligatorios", "error"); return false; }
        f.descripcion_original = f.descripcion_original.toUpperCase();
        f.camiones = lista2(f.camiones); f.motores = lista2(f.motores).map((x) => x.toUpperCase());
        if (f.existencia !== (e.existencia ?? null)) f.existencia_fecha = f.existencia === null ? null : u.hoyISO();
        let r;
        if (p) { Object.assign(p, f); r = p; }
        else {
          r = { id_producto: u.siguienteId(db.t.productos, "id_producto", "P", 3), activo: true, creado_en: u.hoyISO(), fuente_id: null, tiene_no_parte: f.numero_parte_fabricante ? "Sí" : "No", num_imagenes: 0, ...f };
          db.t.productos.push(r);
          db.t.numeros_parte.push({ id_registro: u.siguienteId(db.t.numeros_parte, "id_registro", "NP", 4), id_producto: r.id_producto, tipo_numero: "CODIGO_CARDIEL", marca: "CARDIEL", numero_parte: f.no_parte_cardiel, descripcion: f.descripcion_original, fuente_id: null, url: null, nivel_confianza: "Alta", nota: "Alta en CRM" });
          if (f.numero_parte_fabricante) db.t.numeros_parte.push({ id_registro: u.siguienteId(db.t.numeros_parte, "id_registro", "NP", 4), id_producto: r.id_producto, tipo_numero: "FABRICANTE", marca: f.fabricante || f.marca_comercial, numero_parte: f.numero_parte_fabricante, descripcion: null, fuente_id: null, url: null, nivel_confianza: "Media", nota: "Capturado en CRM" });
        }
        db.guardar("productos", "numeros_parte"); u.aviso(p ? "Producto actualizado" : "Producto creado. El Cerebro ya lo encuentra. Pide a Dirección que capture su precio.");
        if (alGuardar) alGuardar(r);
      } }] });
  }

  function formExistencia(p, alGuardar) {
    u.modal({ titulo: "Actualizar existencia", ancho: 400,
      cuerpo: `<p class="texto-modal">${u.esc(p.descripcion_original)}</p><div class="campos mt-16"><div class="campo c-12"><label>Piezas en existencia</label><input type="number" min="0" name="existencia" value="${p.existencia ?? ""}" placeholder="Deja vacío si no se sabe"></div></div>`,
      acciones: [{ texto: "Cancelar" }, { texto: "Guardar", clase: "btn-pri", fn: (m) => {
        const f = u.leerForm(m);
        p.existencia = f.existencia; p.existencia_fecha = f.existencia === null ? null : u.hoyISO();
        db.guardar("productos"); u.aviso("Existencia actualizada"); alGuardar();
      } }] });
  }

  function formNumero(p, alGuardar) {
    u.modal({ titulo: "Agregar número original o equivalente", ancho: 560,
      cuerpo: `<div class="campos"><div class="campo"><label>Tipo</label><select name="tipo_numero" data-nativo>${u.opciones([{ v: "FABRICANTE", t: "Original (fabricante)" }, { v: "EQUIVALENCIA", t: "Equivalente (otra marca)" }, { v: "FABRICANTE_ALTERNO", t: "Fabricante alterno" }])}</select></div>
        <div class="campo"><label>Marca</label><input name="marca"></div><div class="campo"><label>Número <span class="req">*</span></label><input name="numero_parte"></div>
        <div class="campo"><label>Confianza</label><select name="nivel_confianza" data-nativo>${u.opciones(["Alta", "Media", "Baja"], "Media")}</select></div>
        <div class="campo c-12"><label>¿Dónde se verificó? (URL, opcional)</label><input name="url" placeholder="https://"></div></div>`,
      acciones: [{ texto: "Cancelar" }, { texto: "Agregar", clase: "btn-pri", fn: (m) => {
        const f = u.leerForm(m); if (!f.numero_parte) { u.aviso("Escribe el número", "error"); return false; }
        db.t.numeros_parte.push({ id_registro: u.siguienteId(db.t.numeros_parte, "id_registro", "NP", 4), id_producto: p.id_producto, descripcion: null, fuente_id: null, nota: "Capturado en CRM por " + CRM.usuario().nombre, ...f });
        if (f.tipo_numero === "FABRICANTE" && !p.numero_parte_fabricante) { p.numero_parte_fabricante = f.numero_parte; p.fabricante = p.fabricante || f.marca; db.guardar("productos"); }
        db.guardar("numeros_parte"); u.aviso("Número agregado. Ya se puede buscar en el Cerebro."); alGuardar();
      } }] });
  }

  function formObservacion(p, alGuardar) {
    u.modal({ titulo: "Agregar dato técnico", ancho: 560,
      cuerpo: `<div class="campos"><div class="campo"><label>Dato</label><input name="tipo_dato" list="dl-td" placeholder="medida, aplicación, material…"><datalist id="dl-td">${[...new Set(db.t.observaciones.map((o) => o.tipo_dato))].map((t) => `<option value="${u.esc(t)}">`).join("")}</datalist></div>
        <div class="campo"><label>Valor <span class="req">*</span></label><input name="valor"></div><div class="campo"><label>Unidad</label><input name="unidad" placeholder="in, mm, lb…"></div>
        <div class="campo"><label>Dónde se vio</label><input name="ubicacion_fuente" placeholder="Catálogo pág. 4, etiqueta…"></div>
        <div class="campo c-12"><label>Fuente</label><select name="fuente_id">${u.opciones(db.t.fuentes.map((f) => ({ v: f.id_fuente, t: `${f.id_fuente} · ${f.nombre_fuente}` })), "", "Sin fuente")}</select></div></div>`,
      acciones: [{ texto: "Cancelar" }, { texto: "Agregar", clase: "btn-pri", fn: (m) => {
        const f = u.leerForm(m); if (!f.valor) { u.aviso("Escribe el valor", "error"); return false; }
        db.t.observaciones.push({ id_observacion: u.siguienteId(db.t.observaciones, "id_observacion", "OT", 3), id_producto: p.id_producto, texto_original: f.valor, nivel_confianza: f.fuente_id ? "Alta" : "Media", validacion: "Capturado en CRM", ...f, tipo_dato: (f.tipo_dato || "dato").toLowerCase().replace(/\s+/g, "_") });
        db.guardar("observaciones"); u.aviso("Dato técnico agregado"); alGuardar();
      } }] });
  }

  /* Glosario regional: cómo le dicen a una pieza en otra zona. Con pieza: se liga a ella; sin pieza: equivalencia entre nombres. */
  function glosario(p, alTerminar) {
    const filas = () => u.ordenar(db.t.glosario.filter((g) => !p || g.id_producto === p.id_producto), (g) => u.norm(g.termino));
    const pintar = (m) => {
      const fs = filas();
      u.$("#gl-lista", m).innerHTML = fs.length ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Le dicen</th><th>Equivale a</th><th>Zona</th>${p ? "" : "<th>Pieza</th>"}<th></th></tr></thead><tbody>${fs.map((g) => { const pr = g.id_producto ? db.producto(g.id_producto) : null; return `<tr><td class="principal-celda">${u.esc(g.termino)}</td><td>${u.esc(g.equivale_a || "—")}</td><td>${u.esc(g.region || "—")}</td>${p ? "" : `<td>${pr ? `<a href="#/catalogo/${pr.id_producto}" data-cerrar-modal>${u.esc(pr.no_parte_cardiel)}</a>` : `<span class="tenue">General</span>`}</td>`}<td class="td-acc"><button class="btn-icono" data-borrar-gl="${g.id_termino}" aria-label="Borrar «${u.esc(g.termino)}»">${I("borrar", 15)}</button></td></tr>`; }).join("")}</tbody></table></div>` : `<p class="tenue">Todavía no hay términos.</p>`;
      u.$$("[data-borrar-gl]", m).forEach((b) => b.addEventListener("click", () => { db.t.glosario = db.t.glosario.filter((g) => g.id_termino !== b.dataset.borrarGl); db.guardar("glosario"); pintar(m); }));
    };
    u.modal({ titulo: p ? `También le dicen · ${p.no_parte_cardiel}` : "Glosario regional", ancho: 680,
      cuerpo: `<p class="texto-modal">${p ? `Cómo le dicen a «${u.esc(p.descripcion_original)}» en otras zonas.` : "Nombres que cambian según la zona (ej. «papalote» y «patín»). El Cerebro busca con los dos."}</p>
        <div class="campos mt-16">
          <div class="campo c-4"><label>Le dicen <span class="req">*</span></label><input name="termino" placeholder="Ej. percha"></div>
          <div class="campo c-4"><label>Equivale a</label><input name="equivale_a" value="${p ? u.esc(p.descripcion_original.toLowerCase()) : ""}" placeholder="Ej. soporte de cabina"></div>
          <div class="campo c-4"><label>Zona</label><input name="region" list="dl-zonas" placeholder="Norte, Sur, Bajío…"><datalist id="dl-zonas">${["Norte", "Noreste", "Noroeste", "Bajío", "Occidente", "Centro / CDMX", "Sur", "Sureste", "Golfo"].map((z) => `<option value="${z}">`).join("")}</datalist></div>
        </div>
        <div class="acciones mt-8"><button class="btn btn-sec btn-s" type="button" id="gl-agregar">${I("mas", 15)}Agregar término</button></div>
        <div id="gl-lista" class="mt-16"></div>`,
      alAbrir: (m) => {
        pintar(m);
        u.$("#gl-agregar", m).addEventListener("click", () => {
          const termino = u.$("[name=termino]", m).value.trim(), equivale_a = u.$("[name=equivale_a]", m).value.trim(), region = u.$("[name=region]", m).value.trim();
          if (!termino) { u.aviso("Escribe cómo le dicen", "error"); return; }
          if (!p && !equivale_a) { u.aviso("Escribe a qué equivale", "error"); return; }
          db.t.glosario.push({ id_termino: u.siguienteId(db.t.glosario, "id_termino", "GL", 3), termino, equivale_a: equivale_a || (p ? p.descripcion_original.toLowerCase() : null), region: region || null, id_producto: p ? p.id_producto : null, capturado_por: CRM.usuario().nombre, fecha: u.hoyISO() });
          db.guardar("glosario");
          u.$("[name=termino]", m).value = ""; u.$("[name=region]", m).value = "";
          pintar(m); u.aviso("Término agregado. El Cerebro ya lo entiende.");
        });
        m.addEventListener("click", (e) => { if (e.target.closest("[data-cerrar-modal]")) u.$("[data-cerrar]", m).click(); });
      },
      acciones: [{ texto: "Listo", clase: "btn-pri", fn: () => { if (alTerminar) alTerminar(); } }] });
  }

  CRM.formProducto = formProducto;
})(window.CRM);
