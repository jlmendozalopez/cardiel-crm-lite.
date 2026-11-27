/* Precios: la lista que usan las cotizaciones. Solo Dirección la cambia; ventas la consulta y no la puede mover.
   Cada precio tiene vigencia y puede tener promoción. Vencido = no se cotiza hasta que Dirección lo renueve. */
(function (CRM) {
  "use strict";
  const u = CRM.u, db = CRM.db, I = CRM.icono;
  CRM.vistas = CRM.vistas || {};
  const filtros = { q: "", estado: "", linea: "", pagina: 1 };

  CRM.vistas.precios = {
    render(cont) {
      const puede = CRM.puede("editar_precios");
      const prods = db.t.productos.filter((p) => p.activo !== false);
      const filas = prods.map((p) => ({ p, v: db.precioVigente(p.id_producto) }));
      const cuenta = (e) => filas.filter((f) => f.v.estado === e).length;
      const tarjeta = (e, ico, ayuda) => {
        const est = db.ESTADO_PRECIO[e];
        return `<button class="tarjeta kpi kpi-filtro${filtros.estado === e ? " activo" : ""}" data-estado="${e}" aria-pressed="${filtros.estado === e}">
          <div class="kpi-ico ${est.c === "verde" ? "verde" : est.c === "rojo" ? "rojo" : est.c === "ambar" ? "ambar" : "marino"}">${I(ico, 20)}</div>
          <div><small>${est.t}</small><b>${cuenta(e)}</b><span class="tenue" style="font-size:11.5px">${ayuda}</span></div></button>`;
      };
      cont.innerHTML = `
        <div class="encabezado"><div class="titulos"><h1>Precios</h1><p>La lista de precios que usan las cotizaciones. ${puede ? "Tú defines precio, promoción y vigencia; ventas no los puede cambiar." : "Solo Dirección los cambia. Si un precio está vencido, consulta antes de cotizar."}</p></div>
          <div class="acciones">
            <button class="btn btn-sec" id="btn-excel">${I("descargar", 16)}${puede ? "Plantilla / Excel" : "Excel"}</button>
            ${puede ? `<button class="btn btn-sec" id="btn-renovar">${I("calendario", 16)}Renovar vigencias</button><button class="btn btn-pri" id="btn-cargar">${I("subir", 16)}Cargar lista de precios</button><input type="file" id="in-lista" accept=".xlsx,.csv" hidden>` : ""}
          </div></div>
        ${puede ? "" : `<div class="advertencia azul">${I("candado", 16)}<span>Vista de consulta. Los precios los gobierna Dirección: en la cotización se usan tal cual y no se pueden editar.</span></div>`}
        <div class="rejilla r-4 mt-16">
          ${tarjeta("vigente", "check-circulo", "Listos para cotizar")}
          ${tarjeta("por_vencer", "reloj", `Vencen en ${db.diasAvisoPrecio()} días o menos`)}
          ${tarjeta("vencido", "alerta", "No se cotizan: consultar")}
          ${tarjeta("sin_precio", "dinero", "Falta capturar")}
        </div>
        <div class="tarjeta mt-16">
          <div class="filtros">
            <div class="busqueda">${I("buscar", 16)}<input class="entrada" id="f-q" placeholder="Código, descripción o número de parte…" value="${u.esc(filtros.q)}"></div>
            <select class="entrada" id="f-linea">${u.opciones(db.LINEAS, filtros.linea, "Todas las líneas")}</select>
            <span class="tenue" id="f-conteo" style="margin-left:auto;font-size:12.5px"></span>
          </div>
          <div id="zona"></div>
        </div>`;

      let actuales = [];
      const pintar = () => {
        const n = u.norm(filtros.q), cmp = u.compacto(filtros.q);
        actuales = filas.filter(({ p, v }) => {
          if (filtros.estado && v.estado !== filtros.estado) return false;
          if (filtros.linea && db.linea(p) !== filtros.linea) return false;
          if (!n) return true;
          return u.norm([p.descripcion_original, p.no_parte_cardiel, p.numero_parte_fabricante].join(" ")).includes(n) || (cmp.length >= 3 && u.compacto(p.no_parte_cardiel + p.numero_parte_fabricante).includes(cmp));
        });
        const orden = { vencido: 0, por_vencer: 1, sin_precio: 2, vigente: 3 };
        actuales.sort((a, b) => orden[a.v.estado] - orden[b.v.estado] || (a.v.dias ?? 9e9) - (b.v.dias ?? 9e9));
        u.$("#f-conteo").textContent = `${actuales.length} piezas`;
        const pg = u.paginar(actuales, filtros.pagina, 25);
        u.$("#zona").innerHTML = actuales.length ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Código CARDIEL</th><th>Descripción</th><th>Línea</th><th class="num">Precio</th><th class="num">Promoción</th><th class="num">Precio final</th><th>Vigente hasta</th><th>Estado</th>${puede ? "<th></th>" : ""}</tr></thead><tbody>
          ${pg.filas.map(({ p, v }) => { const est = db.ESTADO_PRECIO[v.estado]; return `<tr>
            <td class="principal-celda nowrap"><a href="#/catalogo/${p.id_producto}">${u.esc(p.no_parte_cardiel || "—")}</a></td>
            <td style="min-width:230px;max-width:360px"><span class="principal-celda">${u.esc(p.descripcion_original)}</span>${p.numero_parte_fabricante ? `<div class="sec mono">${u.esc(p.numero_parte_fabricante)}</div>` : ""}</td>
            <td><span class="insignia">${u.esc(db.linea(p))}</span></td>
            <td class="num">${v.registro ? u.mxn(v.base) : "—"}</td>
            <td class="num">${v.promo ? `<span class="insignia azul">−${v.promo} %</span>` : "—"}</td>
            <td class="num"><b>${v.precio !== null ? u.mxn(v.precio) : v.registro ? `<span class="tenue">Consultar</span>` : "—"}</b></td>
            <td class="nowrap">${v.hasta ? `${u.fFecha(v.hasta)}<div class="sec">${v.dias < 0 ? `venció hace ${-v.dias} d` : v.dias === 0 ? "vence hoy" : `faltan ${v.dias} d`}</div>` : "—"}</td>
            <td><span class="insignia ${est.c}">${est.t}</span></td>
            ${puede ? `<td class="td-acc"><button class="btn-icono" data-editar="${p.id_producto}" title="${v.registro ? "Cambiar precio" : "Capturar precio"}" aria-label="${v.registro ? "Cambiar" : "Capturar"} precio de ${u.esc(p.no_parte_cardiel || "")}">${I("editar", 16)}</button></td>` : ""}
          </tr>`; }).join("")}
        </tbody></table></div>${u.htmlPaginas(pg, actuales.length)}` : `<div class="vacio">${I("dinero", 28)}No hay piezas con esos filtros.</div>`;
        u.$$("[data-editar]").forEach((b) => b.addEventListener("click", () => editar(b.dataset.editar, () => this.render(cont))));
        u.$$("[data-pag]").forEach((b) => b.addEventListener("click", () => { filtros.pagina = +b.dataset.pag; pintar(); }));
      };
      u.$("#f-q").addEventListener("input", u.debounce((e) => { filtros.q = e.target.value; filtros.pagina = 1; pintar(); }, 120));
      u.$("#f-linea").addEventListener("change", (e) => { filtros.linea = e.target.value; filtros.pagina = 1; pintar(); });
      u.$$("[data-estado]").forEach((b) => b.addEventListener("click", () => { filtros.estado = filtros.estado === b.dataset.estado ? "" : b.dataset.estado; filtros.pagina = 1; this.render(cont); }));
      u.$("#btn-excel").addEventListener("click", () => exportar(actuales));
      if (puede) {
        u.$("#btn-cargar").addEventListener("click", () => u.$("#in-lista").click());
        u.$("#in-lista").addEventListener("change", async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) cargar(f, () => this.render(cont)); });
        u.$("#btn-renovar").addEventListener("click", () => renovar(actuales.filter((f) => ["por_vencer", "vencido"].includes(f.v.estado)), () => this.render(cont)));
      }
      pintar();
    },
  };

  function nuevoPrecio(p, datos) {
    const r = { id_precio: u.siguienteId(db.t.precios, "id_precio", "PR", 4), id_producto: p.id_producto, moneda: "MXN",
      actualizado_por: CRM.usuario().nombre, actualizado_en: u.hoyISO(), ...datos };
    db.t.precios.push(r);
    p.precio_lista = r.precio; p.base_precio_lista = "Tabla de precios";
    return r;
  }

  function editar(idp, alGuardar) {
    const p = db.producto(idp); if (!p) return;
    const v = db.precioVigente(idp);
    const hist = db.preciosDe(idp).slice(0, 6);
    const r = v.registro || {};
    u.modal({ titulo: `Precio · ${p.no_parte_cardiel || p.descripcion_original}`, ancho: 560,
      cuerpo: `<p class="texto-modal">${u.esc(p.descripcion_original)}</p>
        <div class="campos mt-16">
          <div class="campo"><label>Precio (MXN, sin IVA) <span class="req">*</span></label><input type="number" step="0.01" min="0" name="precio" value="${r.precio ?? p.precio_lista ?? ""}"></div>
          <div class="campo"><label>Promoción / descuento (%)</label><input type="number" step="0.5" min="0" max="90" name="promocion_pct" value="${r.promocion_pct || ""}" placeholder="0"></div>
          <div class="campo"><label>Vigente desde</label><input type="date" name="vigente_desde" value="${u.hoyISO()}"></div>
          <div class="campo"><label>Vigente hasta <span class="req">*</span></label><input type="date" name="vigente_hasta" value="${r.vigente_hasta && r.vigente_hasta > u.hoyISO() ? r.vigente_hasta : u.iso(new Date(Date.now() + 90 * 864e5))}"></div>
          <div class="campo c-12"><label>Nota (opcional)</label><input name="nota" placeholder="Ej. Aumento de proveedor, promoción de diciembre…"></div>
        </div>
        <p class="tenue mt-8" style="font-size:12px" id="precio-final"></p>
        ${hist.length ? `<h4 class="mt-16" style="font-size:12.5px;color:var(--marino)">Historial</h4><ul class="lista-seg mt-8">${hist.map((x) => `<li><div class="info"><b>${u.mxn(x.precio)}${x.promocion_pct ? ` · −${x.promocion_pct} %` : ""}</b><span>${u.fFecha(x.vigente_desde)} → ${u.fFecha(x.vigente_hasta)} · ${u.esc(x.actualizado_por || "")}${x.nota ? " · " + u.esc(x.nota) : ""}</span></div></li>`).join("")}</ul>` : ""}`,
      alAbrir: (m) => {
        const calc = () => { const pr = Number(u.$("[name=precio]", m).value) || 0, pc = Number(u.$("[name=promocion_pct]", m).value) || 0; u.$("#precio-final", m).textContent = pr ? `Precio final para cotizar: ${u.mxn(pr * (1 - pc / 100))}` : ""; };
        m.addEventListener("input", calc); calc();
      },
      acciones: [{ texto: "Cancelar" }, { texto: "Guardar precio", clase: "btn-pri", icono: "check", fn: (m) => {
        const f = u.leerForm(m);
        if (!(f.precio > 0)) { u.aviso("Escribe un precio mayor a cero", "error"); return false; }
        if (!f.vigente_hasta || (f.vigente_desde && f.vigente_hasta < f.vigente_desde)) { u.aviso("Revisa la vigencia: «hasta» debe ser posterior a «desde»", "error"); return false; }
        nuevoPrecio(p, { precio: f.precio, promocion_pct: f.promocion_pct || 0, vigente_desde: f.vigente_desde || u.hoyISO(), vigente_hasta: f.vigente_hasta, nota: f.nota });
        db.guardar("precios", "productos"); CRM.refrescarMenu();
        u.aviso("Precio guardado. Las cotizaciones nuevas ya lo usan.");
        if (alGuardar) alGuardar();
      } }] });
  }

  function renovar(lista, alTerminar) {
    if (!lista.length) { u.aviso("No hay precios por vencer ni vencidos con estos filtros.", "info"); return; }
    u.modal({ titulo: `Renovar ${lista.length} precio${lista.length === 1 ? "" : "s"}`, ancho: 480,
      cuerpo: `<p class="texto-modal">Se conserva el mismo precio y promoción; solo cambia la vigencia. Aplica a los ${lista.length} que están por vencer o vencidos en la vista actual.</p>
        <div class="campos mt-16"><div class="campo"><label>Nueva vigencia hasta</label><input type="date" name="hasta" value="${u.iso(new Date(Date.now() + 90 * 864e5))}"></div>
        <div class="campo"><label>Ajuste de precio (%)</label><input type="number" step="0.5" name="ajuste" placeholder="0 = igual" title="Ej. 5 sube 5 %, -3 baja 3 %"></div></div>`,
      acciones: [{ texto: "Cancelar" }, { texto: "Renovar", clase: "btn-pri", icono: "check", fn: (m) => {
        const f = u.leerForm(m);
        if (!f.hasta || f.hasta <= u.hoyISO()) { u.aviso("La nueva vigencia debe ser una fecha futura", "error"); return false; }
        const k = 1 + (Number(f.ajuste) || 0) / 100;
        lista.forEach(({ p, v }) => nuevoPrecio(p, { precio: Math.round(v.registro.precio * k * 100) / 100, promocion_pct: v.registro.promocion_pct || 0, vigente_desde: u.hoyISO(), vigente_hasta: f.hasta, nota: f.ajuste ? `Renovación con ajuste de ${f.ajuste} %` : "Renovación de vigencia" }));
        db.guardar("precios", "productos"); CRM.refrescarMenu();
        u.aviso(`${lista.length} precios renovados hasta ${u.fFecha(f.hasta)}`);
        alTerminar();
      } }] });
  }

  function exportar(lista) {
    CRM.excel({
      archivo: `CARDIEL_precios_${u.hoyISO()}.xlsx`, hoja: "Precios", titulo: "Lista de precios CARDIEL",
      subtitulo: `${lista.length} piezas · para cargar cambios: edita Precio, Promoción % y Vigente hasta, y súbelo en Precios → Cargar lista · generado ${u.fFecha(u.hoyISO())}`,
      columnas: [{ t: "Código CARDIEL", w: 18 }, { t: "Descripción", w: 46 }, { t: "Línea", w: 18 }, { t: "Precio", w: 14, tipo: "mxn" }, { t: "Promoción %", w: 12, tipo: "num" },
        { t: "Vigente hasta", w: 14, tipo: "fecha" }, { t: "Estado", w: 16 }, { t: "Nota", w: 30 }],
      filas: lista.map(({ p, v }) => [p.no_parte_cardiel, p.descripcion_original, db.linea(p), v.registro ? v.base : null, v.promo || null, v.hasta || null, db.ESTADO_PRECIO[v.estado].t, ""]),
    });
  }

  /* Carga de la lista en Excel: busca las columnas por su encabezado, muestra lo que va a cambiar y pide confirmar. */
  async function cargar(archivo, alTerminar) {
    let filas;
    try { filas = await CRM.leerExcel(archivo); } catch (e) { u.aviso(e.message, "error"); return; }
    const norm = (s) => u.norm(s).replace(/[^a-z0-9 %]/g, " ").replace(/\s+/g, " ").trim();
    const iEnc = filas.findIndex((f) => f.some((c) => /codigo|clave|no\.? ?parte/.test(norm(c))) && f.some((c) => /precio/.test(norm(c))));
    if (iEnc < 0) { u.aviso("No encontré los encabezados. El Excel debe tener al menos las columnas «Código CARDIEL» y «Precio».", "error"); return; }
    const enc = filas[iEnc].map(norm);
    const busca = (...re) => enc.findIndex((c) => re.some((r) => r.test(c)));
    const cCod = busca(/codigo|clave/, /parte/), cPre = busca(/^precio$/, /precio(?! final)/), cPro = busca(/promo|descuento/), cHas = busca(/hasta|vigencia|vence/), cNota = busca(/nota|comentario/);
    const porCodigo = new Map(db.t.productos.filter((p) => p.activo !== false).map((p) => [u.compacto(p.no_parte_cardiel), p]));
    const cambios = [], noEncontrados = [], errores = [];
    for (const f of filas.slice(iEnc + 1)) {
      const cod = String(f[cCod] ?? "").trim(); if (!cod) continue;
      const p = porCodigo.get(u.compacto(cod));
      const precio = Number(String(f[cPre] ?? "").replace(/[$,\s]/g, ""));
      if (!p) { noEncontrados.push(cod); continue; }
      if (!(precio > 0)) { errores.push(`${cod}: precio vacío o no válido`); continue; }
      const hasta = cHas >= 0 ? CRM.fechaExcel(f[cHas]) : null;
      cambios.push({ p, precio, promo: cPro >= 0 ? Number(String(f[cPro] ?? "").replace(/[%\s]/g, "")) || 0 : 0, hasta: hasta || u.iso(new Date(Date.now() + 90 * 864e5)), nota: cNota >= 0 ? f[cNota] : null, antes: db.precioVigente(p.id_producto) });
    }
    if (!cambios.length) { u.aviso(`No hay precios válidos para cargar.${noEncontrados.length ? ` ${noEncontrados.length} códigos no existen en el catálogo.` : ""}`, "error"); return; }
    const suben = cambios.filter((c) => c.antes.base && c.precio > c.antes.base).length, bajan = cambios.filter((c) => c.antes.base && c.precio < c.antes.base).length;
    u.modal({ titulo: "Revisar lista de precios", ancho: 640,
      cuerpo: `<p class="texto-modal"><b>${u.esc(archivo.name)}</b>: ${cambios.length} precios listos · ${suben} suben · ${bajan} bajan · ${cambios.length - suben - bajan} nuevos o iguales.</p>
        ${noEncontrados.length ? `<div class="advertencia mt-8">${I("alerta", 16)}<span>${noEncontrados.length} códigos no están en el catálogo y se ignoran: ${u.esc(noEncontrados.slice(0, 8).join(", "))}${noEncontrados.length > 8 ? "…" : ""}</span></div>` : ""}
        ${errores.length ? `<div class="advertencia mt-8">${I("alerta", 16)}<span>${u.esc(errores.slice(0, 5).join(" · "))}${errores.length > 5 ? "…" : ""}</span></div>` : ""}
        <div class="tabla-cont mt-16" style="max-height:300px;overflow:auto"><table class="tabla"><thead><tr><th>Código</th><th class="num">Antes</th><th class="num">Nuevo</th><th class="num">Promo</th><th>Hasta</th></tr></thead><tbody>
        ${cambios.slice(0, 60).map((c) => `<tr><td class="principal-celda">${u.esc(c.p.no_parte_cardiel)}</td><td class="num">${c.antes.base ? u.mxn(c.antes.base) : "—"}</td><td class="num"><b>${u.mxn(c.precio)}</b></td><td class="num">${c.promo ? c.promo + " %" : "—"}</td><td class="nowrap">${u.fFecha(c.hasta)}</td></tr>`).join("")}
        </tbody></table></div>${cambios.length > 60 ? `<p class="tenue mt-8">Y ${cambios.length - 60} más.</p>` : ""}`,
      acciones: [{ texto: "Cancelar" }, { texto: `Aplicar ${cambios.length} precios`, clase: "btn-pri", icono: "check", fn: () => {
        cambios.forEach((c) => nuevoPrecio(c.p, { precio: c.precio, promocion_pct: c.promo, vigente_desde: u.hoyISO(), vigente_hasta: c.hasta, nota: c.nota || `Cargado de ${archivo.name}` }));
        db.t.documentos.push({ id_documento: u.siguienteId(db.t.documentos, "id_documento", "D", 4), nombre: archivo.name, tipo: "Lista de precios", origen: "CARDIEL", productos: [],
          descripcion: `Lista de precios: ${cambios.length} piezas`, texto_clave: null, archivo: null, estado: "validado", subido_por: CRM.usuario().nombre, subido_en: u.hoyISO(), validado_por: CRM.usuario().nombre, validado_en: u.hoyISO() });
        db.guardar("precios", "productos", "documentos"); CRM.refrescarMenu();
        u.aviso(`${cambios.length} precios cargados. Las cotizaciones nuevas ya los usan.`);
        alTerminar();
      } }] });
  }
  CRM.editarPrecio = editar;
})(window.CRM);
