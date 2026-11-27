/* Inicio: cada puesto ve su tablero. Lo que pide atención hoy, el pipeline comercial y cómo va el mes (con descarga a Excel). */
(function (CRM) {
  "use strict";
  const u = CRM.u, db = CRM.db, I = CRM.icono;
  CRM.vistas = CRM.vistas || {};
  const estado = { mes: null, equipo: sessionStorage.getItem("cardiel_pipeline_equipo") === "1" };

  /* Qué ve cada puesto en Inicio. */
  const SECCIONES = {
    "Dirección": ["seguimiento", "pipeline", "mes", "precios", "canales", "motivos", "cerebro", "actividad"],
    "Ventas": ["seguimiento", "pipeline", "mes", "motivos", "actividad"],
    "Compras": ["pipeline", "mes", "precios", "cerebro", "actividad"],
    "Marketing": ["pipeline", "canales", "mes", "cerebro", "actividad"],
    "Administración": ["mes", "ganadas", "actividad"],
  };

  const claveMes = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const nombreMes = (k) => { const [a, m] = k.split("-"); return `${u.MESES[Number(m) - 1]} ${a}`; };
  const prom = (xs) => { const v = xs.filter((x) => x !== null && x !== undefined); return v.length ? u.suma(v, (x) => x) / v.length : null; };
  const dias1 = (v) => (v === null ? "—" : `${v.toFixed(1).replace(".0", "")} d`);

  /* Indicadores de un mes: lo cotizado ese mes y lo que se cerró ese mes. */
  function delMes(k, cots) {
    const cotizadas = cots.filter((c) => (c.fecha || "").startsWith(k) && !["prospeccion", "diagnostico"].includes(db.fase(c)));
    const cerradas = cots.filter((c) => !db.abierta(c) && (db.fechaCierre(c) || "").startsWith(k));
    const ganadas = cerradas.filter((c) => c.etapa === "ganada");
    const nuevos = cots.filter((c) => (db.inicio(c) || "").startsWith(k));
    return {
      k, cotizadas, cerradas, ganadas, nuevos,
      cotizado: u.suma(cotizadas, db.totalCot), ganado: u.suma(ganadas, db.totalCot),
      cierre: cerradas.length ? ganadas.length / cerradas.length : null,
      diasCotizar: prom(cotizadas.map(db.diasCotizar)), ciclo: prom(cerradas.map(db.diasCiclo)),
    };
  }

  CRM.vistas.inicio = {
    render(cont) {
      const us = CRM.usuario();
      const ver = new Set(SECCIONES[us.rol] || SECCIONES["Ventas"]);
      const todas = db.t.cotizaciones;
      const mias = (c) => u.norm(c.vendedor || c.elaboro || "") === u.norm(us.nombre);
      const propias = us.rol === "Ventas" && !estado.equipo && todas.some(mias);
      const cots = propias ? todas.filter(mias) : todas;
      const hoy = u.hoy();
      const hace = (n) => u.iso(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - n));

      /* Meses: el selector muestra los últimos 12; por omisión, el último con movimiento. */
      const meses = [];
      for (let i = 11; i >= 0; i--) meses.push(claveMes(new Date(hoy.getFullYear(), hoy.getMonth() - i, 1)));
      if (!estado.mes || !meses.includes(estado.mes)) estado.mes = [...meses].reverse().find((k) => todas.filter((c) => (c.fecha || "").startsWith(k) && !["prospeccion", "diagnostico"].includes(db.fase(c))).length >= 3) || meses[11];
      const iMes = meses.indexOf(estado.mes);
      const M = delMes(estado.mes, cots), A = iMes > 0 ? delMes(meses[iMes - 1], cots) : null;
      const serie = meses.map((k) => { const x = delMes(k, cots); return { t: u.MESES_C[Number(k.slice(5)) - 1], v: x.cotizado, v2: x.ganado }; });

      const seguimiento = u.ordenar(cots.filter(db.requiereSeguimiento), (c) => u.dias(db.ultimaActividad(c)), true);
      const diasSin = (c) => u.dias(db.ultimaActividad(c));
      const rescatar = seguimiento.filter((c) => !c.proximo_seguimiento && diasSin(c) > 30);
      const deHoy = seguimiento.filter((c) => !rescatar.includes(c)).sort((a, b) => (b.proximo_seguimiento ? 1 : 0) - (a.proximo_seguimiento ? 1 : 0) || diasSin(b) - diasSin(a));
      const atajos = [...new Set(u.ordenar((db.t.consultas || []).filter((c) => !c.oculta_atajo && !c.oculta), (c) => c.fecha, true).map((c) => c.texto))].slice(0, 3);
      const hora = new Date().getHours();

      const ficha = (c, calma) => {
        const cliente = db.nombreCliente(c.id_cliente);
        const espera = c.proximo_seguimiento
          ? { ico: "calendario", t: u.fFecha(c.proximo_seguimiento).replace(/ \d{4}$/, ""), largo: `programado el ${u.fFecha(c.proximo_seguimiento)}` }
          : { ico: "reloj", t: `${diasSin(c)} d`, largo: `${diasSin(c)} días sin movimiento` };
        return `<li><button type="button" class="ficha${calma ? " calma" : ""}" data-ficha="${c.id_cotizacion}" title="${u.esc(cliente)} · ${c.id_cotizacion}" aria-label="${u.esc(cliente)}, ${c.id_cotizacion}, ${espera.largo}. Ver detalle">
          <span class="ficha-sup"><span class="avatar s" aria-hidden="true">${u.esc(u.iniciales(cliente))}</span><span class="ficha-espera">${I(espera.ico, 14)}${espera.t}</span></span>
          <span class="ficha-nombre">${u.esc(cliente)}</span>
        </button></li>`;
      };

      const s = {};
      s.seguimiento = `<div class="rejilla r-2-1 mt-16">
        <div class="tarjeta">
          <div class="tarjeta-cab"><h2 class="h3">Seguimiento de hoy</h2><a class="btn btn-texto btn-s" href="#/cotizaciones">Ver todas ${I("flecha", 15)}</a></div>
          ${deHoy.length ? `<ul class="fichas">${deHoy.slice(0, 8).map((c) => ficha(c)).join("")}</ul>${deHoy.length > 8 ? `<div class="pie-tarjeta">Y ${deHoy.length - 8} más en el tablero.</div>` : ""}`
            : `<div class="vacio">${I("check-circulo", 28)}Todo al día. Nadie espera respuesta hoy.</div>`}
        </div>
        <div class="tarjeta">
          <div class="tarjeta-cab"><h2 class="h3">Rescatar o cerrar</h2><span class="sub">más de 30 días</span></div>
          ${rescatar.length ? `<ul class="fichas">${rescatar.slice(0, 4).map((c) => ficha(c, true)).join("")}</ul>
            <div class="pie-tarjeta"><span>${rescatar.length > 4 ? `Y ${rescatar.length - 4} más.` : ""}</span><button class="btn btn-sec btn-s" id="btn-cerrar-viejas">Cerrar las ${rescatar.length}</button></div>`
            : `<div class="vacio">${I("check-circulo", 28)}Nada pendiente de cerrar.</div>`}
        </div>
      </div>`;

      /* Pipeline: las 5 etapas con cuántos hay y las 3 más recientes de cada una. Cierre: lo cerrado en el mes elegido. */
      s.pipeline = (() => {
        const enFase = (f) => u.ordenar(cots.filter((c) => db.fase(c) === f && (f !== "cierre" || (db.fechaCierre(c) || "").startsWith(estado.mes))), (c) => (db.fechaCierre(c) || c.fecha || "") + c.id_cotizacion, true);
        return `<div class="tarjeta mt-16 pipeline-tarjeta">
          <div class="tarjeta-cab"><div><h2 class="h3">Pipeline comercial</h2><span class="sub">${propias ? "Tus oportunidades" : "Todo el equipo"} · en qué etapa está cada cliente</span></div>
            <div class="acciones">${us.rol === "Ventas" ? `<div class="segmentado segmentado-s"><button data-equipo="0" class="${propias ? "activo" : ""}">Mías</button><button data-equipo="1" class="${propias ? "" : "activo"}">Equipo</button></div>` : ""}
            <button class="btn btn-sec btn-s" id="btn-prospecto-inicio">${I("mas", 14)}Prospecto</button><a class="btn btn-texto btn-s" href="#/cotizaciones">Ver todos ${I("flecha", 15)}</a></div></div>
          <div class="pipeline">${db.FASES.map((f) => {
            const l = enFase(f.id);
            return `<div class="pipe-col" data-etapa="${f.id}">
              <div class="pipe-cab" title="${u.esc(f.ayuda)}"><span>${u.esc(f.corto || f.t)}</span><b>${l.length}</b></div>
              <div class="pipe-cuerpo">${l.slice(0, 3).map((c) => { const ln = db.lineasCot(c.id_cotizacion)[0]; const fch = db.fechaCierre(c) || c.fecha; return `<a class="pipe-card" href="#/cotizaciones/${c.id_cotizacion}">
                <b>${u.esc(db.nombreCliente(c.id_cliente))}</b><span>${u.esc(ln ? ln.descripcion_documento : "Sin partidas")}</span>
                <small>${u.fFecha(fch)}${f.id === "cierre" ? ` · <span class="insignia etapa-${c.etapa}">${db.etapa(c.etapa).t}</span>` : ""}${db.requiereSeguimiento(c) ? `<i class="punto" title="Pide seguimiento"></i>` : ""}</small></a>`; }).join("") || `<p class="pipe-vacia">Vacía</p>`}
              ${l.length > 3 ? `<a class="pipe-mas" href="#/cotizaciones">+ ${l.length - 3} más</a>` : ""}</div></div>`;
          }).join("")}</div>
          <p class="pie-tarjeta tenue" style="font-size:12px">Cierre muestra lo cerrado en ${nombreMes(estado.mes)} (cámbialo en «Cómo va el mes»). Ciclo promedio, de que llegó a que se cerró: <b>${dias1(M.ciclo)}</b>.</p>
        </div>`;
      })();

      const delta = (a, b, menorEsMejor) => {
        if (a === null || b === null || b === 0 || a === undefined) return "";
        const d = (a - b) / Math.abs(b);
        if (Math.abs(d) < 0.005) return `<span class="delta">= mes anterior</span>`;
        const bueno = menorEsMejor ? d < 0 : d > 0;
        return `<span class="delta ${bueno ? "bien" : "mal"}">${d > 0 ? "▲" : "▼"} ${Math.abs(Math.round(d * 100))} % vs mes anterior</span>`;
      };
      s.mes = `<div class="seccion-titulo"><h2>Cómo va el mes</h2>
          <div class="acciones"><label class="sr-only" for="sel-mes">Mes</label><select class="entrada entrada-s" id="sel-mes" data-nativo>${u.opciones([...meses].reverse().map((k) => ({ v: k, t: nombreMes(k).replace(/^./, (x) => x.toUpperCase()) })), estado.mes)}</select>
          <button class="btn btn-sec btn-s" id="btn-excel-mes">${I("descargar", 15)}Excel del mes</button><span class="tenue" style="font-size:12px">MXN antes de IVA${propias ? " · tus cotizaciones" : ""}</span></div></div>
        <div class="tarjeta negocio">
          ${stat("Cotizado", u.mxnCorto(M.cotizado), `${M.cotizadas.length} cotizaciones`, delta(M.cotizado, A && A.cotizado))}
          ${stat("Ganado", u.mxnCorto(M.ganado), `${M.ganadas.length} ganadas`, delta(M.ganado, A && A.ganado))}
          ${stat("Tasa de cierre", M.cierre === null ? "—" : u.pct(M.cierre), `${M.ganadas.length} de ${M.cerradas.length} cerradas`, delta(M.cierre, A && A.cierre))}
          ${stat("Tiempo para cotizar", dias1(M.diasCotizar), "de la solicitud a la cotización · meta: bajarlo 50 %", delta(M.diasCotizar, A && A.diasCotizar, true))}
        </div>
        <div class="tarjeta mt-16">
          <div class="tarjeta-cab"><h3>Cotizado y ganado · 12 meses</h3><span class="sub">mes elegido: ${nombreMes(estado.mes)}</span></div>
          <div class="tarjeta-cuerpo">${CRM.graf.columnas({ datos: serie, leyenda: ["Cotizado", "Ganado"], color: "#C9D4E5", color2: "#0F2747", resaltar: iMes })}</div>
        </div>`;

      s.precios = (() => {
        const ps = db.t.productos.filter((p) => p.activo !== false).map((p) => ({ p, v: db.precioVigente(p.id_producto) }));
        const pv = ps.filter((x) => x.v.estado === "por_vencer").sort((a, b) => a.v.dias - b.v.dias), ve = ps.filter((x) => x.v.estado === "vencido"), sp = ps.filter((x) => x.v.estado === "sin_precio");
        return `<div class="tarjeta"><div class="tarjeta-cab"><h3>Precios</h3><a class="btn btn-texto btn-s" href="#/precios">Ver lista ${I("flecha", 15)}</a></div><div class="tarjeta-cuerpo">
          <div class="medidor"><div class="fila"><span><span class="insignia ambar">Por vencer</span></span><b>${pv.length}</b></div><div class="fila"><span><span class="insignia rojo">Vencidos · no se cotizan</span></span><b>${ve.length}</b></div><div class="fila"><span><span class="insignia borde">Sin precio</span></span><b>${sp.length}</b></div></div>
          ${pv.length ? `<ul class="lista-compacta mt-8">${pv.slice(0, 4).map((x) => `<li><a href="#/catalogo/${x.p.id_producto}">${u.esc(x.p.no_parte_cardiel)}</a><span>${x.v.dias === 0 ? "vence hoy" : `en ${x.v.dias} d`}</span></li>`).join("")}</ul>` : ""}
        </div></div>`;
      })();

      s.canales = (() => {
        const porCanal = [...u.agrupar(M.nuevos, (c) => c.canal || "Sin registrar")].map(([k, v]) => ({ k, n: v.length, g: v.filter((c) => c.etapa === "ganada").length })).sort((a, b) => b.n - a.n);
        const max = Math.max(1, ...porCanal.map((x) => x.n));
        const prospectos = M.nuevos.filter((c) => db.fase(c) === "prospeccion" || (db.cliente(c.id_cliente) || {}).es_prospecto).length;
        return `<div class="tarjeta"><div class="tarjeta-cab"><h3>¿Por dónde llegan?</h3><span class="sub">${nombreMes(estado.mes)} · ${M.nuevos.length} solicitudes</span></div>
          <div class="tarjeta-cuerpo"><div class="barras-h">${porCanal.length ? porCanal.map((m) => `<div class="barra-h"><div class="fila"><b>${u.esc(m.k)}</b><span>${m.n}${m.g ? ` · ${m.g} ganadas` : ""}</span></div><div class="pista"><i style="width:${(m.n / max) * 100}%"></i></div></div>`).join("") : `<p class="tenue">Sin solicitudes este mes.</p>`}</div>
          <p class="tenue mt-8" style="font-size:12px">${prospectos ? `${prospectos} prospecto${prospectos === 1 ? "" : "s"} nuevo${prospectos === 1 ? "" : "s"}. ` : ""}Registra el canal en cada prospecto para medir qué campaña funciona.</p></div></div>`;
      })();

      s.motivos = (() => {
        const perdidas = cots.filter((c) => c.etapa === "perdida" && c.fecha >= hace(365));
        const motivos = [...u.agrupar(perdidas, (c) => c.motivo_perdida || "Sin motivo registrado")].map(([k, v]) => ({ k, n: v.length })).sort((a, b) => b.n - a.n);
        const maxMot = Math.max(1, ...motivos.map((m) => m.n));
        return `<div class="tarjeta"><div class="tarjeta-cab"><h3>Por qué se pierden</h3><span class="sub">12 meses · ${perdidas.length}</span></div>
          <div class="tarjeta-cuerpo"><div class="barras-h">${motivos.length ? motivos.slice(0, 6).map((m) => `<div class="barra-h"><div class="fila"><b>${u.esc(m.k)}</b><span>${m.n}</span></div><div class="pista"><i style="width:${(m.n / maxMot) * 100}%"></i></div></div>`).join("") : `<p class="tenue">Sin cotizaciones perdidas.</p>`}</div></div></div>`;
      })();

      s.cerebro = (() => {
        const prods = db.t.productos.filter((p) => p.activo !== false);
        const comp = prods.map((p) => db.completitud(p).pct);
        const consultas = db.t.consultas || [];
        const conEvidencia = consultas.filter((c) => !c.abstencion).length;
        return `<div class="tarjeta"><div class="tarjeta-cab"><h3>Conocimiento del Cerebro</h3><a class="btn btn-texto btn-s" href="#/catalogo">Catálogo ${I("flecha", 15)}</a></div>
          <div class="tarjeta-cuerpo" style="display:flex;gap:18px;align-items:center">
            ${CRM.graf.dona(u.suma(comp, (x) => x) / (comp.length || 1), "#2D7FF9", 104)}
            <div class="medidor" style="flex:1">
              <div class="fila"><span>Productos activos</span><b>${prods.length}</b></div>
              <div class="fila"><span>Con foto aprobada</span><b>${prods.filter((p) => p.foto_aprobada).length}</b></div>
              <div class="fila"><span>Términos regionales</span><b>${db.t.glosario.length}</b></div>
              <div class="fila"><span>Consultas con evidencia</span><b>${consultas.length ? u.pct(conEvidencia / consultas.length) : "—"}</b></div>
            </div></div></div>`;
      })();

      s.ganadas = `<div class="tarjeta"><div class="tarjeta-cab"><h3>Ganadas en ${nombreMes(estado.mes)}</h3><span class="sub">${M.ganadas.length} · ${u.mxn(M.ganado)} antes de IVA</span></div>
        ${M.ganadas.length ? `<div class="tabla-cont"><table class="tabla"><thead><tr><th>Folio</th><th>Cliente</th><th>Cerrada</th><th class="num">Total s/IVA</th></tr></thead><tbody>${u.ordenar(M.ganadas, (c) => db.fechaCierre(c), true).slice(0, 12).map((c) => `<tr class="clic" data-cot="${c.id_cotizacion}"><td class="principal-celda">${c.id_cotizacion}</td><td>${u.esc(db.nombreCliente(c.id_cliente))}</td><td class="nowrap">${u.fFecha(db.fechaCierre(c))}</td><td class="num">${u.mxn(db.totalCot(c))}</td></tr>`).join("")}</tbody></table></div>
          <p class="pie-tarjeta tenue" style="font-size:12px">El control de facturas (pagadas, pendientes y vencidas) llega en la Etapa 2.</p>` : `<div class="vacio">Sin ventas ganadas este mes.</div>`}</div>`;

      s.actividad = (() => {
        const act = u.ordenar(db.t.actividades, (a) => a.fecha + a.id_actividad, true).slice(0, 7);
        return `<div class="tarjeta"><div class="tarjeta-cab"><h3>Actividad reciente</h3></div>
          <ul class="actividad">${act.map((a) => `<li><span class="marca-act ${a.tipo === "ganada" ? "verde" : a.tipo === "perdida" ? "rojo" : a.tipo === "cerebro" ? "azul" : ""}">${I(a.tipo === "ganada" ? "check" : a.tipo === "perdida" ? "x" : a.tipo === "nota" ? "nota" : a.tipo === "cerebro" ? "cerebro" : a.tipo === "documento" ? "documentos" : "cotizacion", 15)}</span>
            <div><b>${u.esc(a.texto)}</b><small>${a.id_cotizacion ? `<a href="#/cotizaciones/${a.id_cotizacion}">${a.id_cotizacion}</a> · ` : ""}${u.esc(a.id_cliente ? db.nombreCliente(a.id_cliente) : "")} · ${u.relativo(a.fecha)}</small></div></li>`).join("")}</ul></div>`;
      })();

      const abajo = ["precios", "canales", "motivos", "ganadas", "cerebro", "actividad"].filter((k) => ver.has(k));
      cont.innerHTML = `
      <section class="saludo tarjeta" aria-labelledby="saludo-titulo">
        <div>
          <h1 id="saludo-titulo">${hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches"}, ${u.esc(us.nombre.split(" ")[0])}</h1>
          <p>${u.fFechaLarga(u.hoyISO())} · ${u.esc(us.puesto || us.rol)}${ver.has("seguimiento") ? ` · ${deHoy.length ? `${deHoy.length} seguimiento${deHoy.length === 1 ? "" : "s"} para hoy` : "Sin seguimientos urgentes hoy"}` : ""}</p>
        </div>
        <div>
          <label class="pregunta-titulo" for="pregunta-inicio">¿Qué pieza te pidieron?</label>
          <form class="pregunta con-dictado" id="form-pregunta">
            ${I("cerebro", 20)}
            <input id="pregunta-inicio" data-dictado placeholder="Ej. buje trifuncional Hendrickson 7/8" autocomplete="off">
            <button class="btn btn-pri" type="submit">Consultar al Cerebro</button>
          </form>
        </div>
        ${atajos.length ? `<div class="atajos" aria-label="Consultas recientes">${atajos.map((t) => `<span class="atajo"><button type="button" data-preg="${u.esc(t)}">${u.esc(t)}</button><button type="button" class="quitar" data-quitar-atajo="${u.esc(t)}" aria-label="Quitar «${u.esc(t)}» de recientes" title="Quitar">${I("x", 13)}</button></span>`).join("")}</div>` : ""}
      </section>
      ${ver.has("seguimiento") ? s.seguimiento : ""}
      ${ver.has("pipeline") ? s.pipeline : ""}
      ${ver.has("mes") ? s.mes : ""}
      ${abajo.length ? `<div class="rejilla r-3 mt-16">${abajo.map((k) => s[k]).join("")}</div>` : ""}`;

      const repintar = () => { if (u.$(".saludo")) this.render(cont); };
      u.$("#form-pregunta").addEventListener("submit", (e) => { e.preventDefault(); const q = u.$("#pregunta-inicio").value.trim(); if (q) CRM.preguntar(q); else u.$("#pregunta-inicio").focus(); });
      u.$$("[data-preg]").forEach((b) => b.addEventListener("click", () => CRM.preguntar(b.dataset.preg)));
      u.$$("[data-quitar-atajo]").forEach((b) => b.addEventListener("click", () => {
        const texto = b.dataset.quitarAtajo;
        const marcadas = (db.t.consultas || []).filter((c) => c.texto === texto && !c.oculta_atajo);
        marcadas.forEach((c) => (c.oculta_atajo = true));
        db.guardar("consultas"); repintar();
        u.aviso(`Quitaste «${texto}» de recientes`, "ok", { texto: "Deshacer", fn: () => { marcadas.forEach((c) => delete c.oculta_atajo); db.guardar("consultas"); repintar(); } });
      }));
      u.$$("[data-ficha]").forEach((b) => b.addEventListener("click", () => {
        const c = db.cotizacion(b.dataset.ficha);
        detalle(c, rescatar.includes(c), { repintar, cerrar: (lista) => cerrarSinRespuesta(lista, repintar) });
      }));
      u.$$("[data-equipo]").forEach((b) => b.addEventListener("click", () => { estado.equipo = b.dataset.equipo === "1"; sessionStorage.setItem("cardiel_pipeline_equipo", estado.equipo ? "1" : "0"); repintar(); }));
      u.$$("[data-cot]").forEach((tr) => tr.addEventListener("click", () => CRM.ir("cotizaciones/" + tr.dataset.cot)));
      const bp = u.$("#btn-prospecto-inicio"); if (bp) bp.addEventListener("click", () => CRM.nuevoProspecto(repintar));
      const sm = u.$("#sel-mes"); if (sm) sm.addEventListener("change", (e) => { estado.mes = e.target.value; repintar(); });
      const be = u.$("#btn-excel-mes"); if (be) be.addEventListener("click", () => excelMes(M, propias));
      const bc = u.$("#btn-cerrar-viejas");
      if (bc) bc.addEventListener("click", async () => {
        const n = rescatar.length;
        if (!(await u.confirmar(`Cerrar ${n} cotizaciones viejas`, `Pasarán a «Sin respuesta» porque llevan más de 30 días sin movimiento. Si algún cliente vuelve, la reabres desde su cotización.`, `Marcar ${n} sin respuesta`))) return;
        cerrarSinRespuesta(rescatar, repintar);
      });
    },
  };

  /* Excel del mes: una fila por cotización con etapa, canal y tiempos. */
  function excelMes(M, propias) {
    const filas = u.ordenar([...new Set([...M.cotizadas, ...M.cerradas, ...M.nuevos])], (c) => c.fecha, true).map((c) => [
      c.id_cotizacion, db.inicio(c), c.fecha, db.nombreCliente(c.id_cliente), c.canal || "", db.etapa(c.etapa).t, db.totalCot(c) || null,
      db.diasCotizar(c), db.fechaCierre(c), db.diasCiclo(c), c.motivo_perdida || "", c.vendedor || c.elaboro || ""]);
    CRM.excel({
      archivo: `CARDIEL_resumen_${M.k}.xlsx`, hoja: M.k, titulo: `Resumen comercial · ${nombreMes(M.k)}`,
      subtitulo: [`Cotizado ${u.mxn(M.cotizado)}`, `ganado ${u.mxn(M.ganado)}`, `tasa de cierre ${M.cierre === null ? "—" : u.pct(M.cierre)}`, `tiempo para cotizar ${dias1(M.diasCotizar)}`, propias ? `solo ${CRM.usuario().nombre}` : "todo el equipo", `generado ${u.fFecha(u.hoyISO())}`].join(" · "),
      columnas: [{ t: "Folio", w: 11 }, { t: "Llegó", w: 11, tipo: "fecha" }, { t: "Cotizada", w: 11, tipo: "fecha" }, { t: "Cliente", w: 30 }, { t: "Canal", w: 16 }, { t: "Etapa", w: 16 },
        { t: "Total s/IVA", w: 15, tipo: "mxn", total: true }, { t: "Días para cotizar", w: 10, tipo: "num" }, { t: "Cerrada", w: 11, tipo: "fecha" }, { t: "Días de ciclo", w: 10, tipo: "num" }, { t: "Motivo de pérdida", w: 22 }, { t: "Vendedor", w: 20 }],
      filas,
    });
  }

  /* Pasa cotizaciones a «Sin respuesta» con opción de deshacer (incluye borrar las notas que se agregaron). */
  function cerrarSinRespuesta(lista, repintar) {
    const previas = lista.map((c) => ({ c, etapa: c.etapa, prox: c.proximo_seguimiento, cierre: c.fecha_cierre }));
    const desde = db.t.actividades.length;
    lista.forEach((c) => { const antes = c.etapa; c.etapa = "sin_respuesta"; c.proximo_seguimiento = null; CRM.alCambiarEtapa(c, antes); db.registrarActividad({ tipo: "nota", id_cotizacion: c.id_cotizacion, id_cliente: c.id_cliente, texto: "Cerrada sin respuesta (más de 30 días)" }); });
    const notas = new Set(db.t.actividades.slice(desde));
    db.guardar("cotizaciones"); CRM.refrescarMenu(); repintar();
    const n = lista.length;
    u.aviso(n === 1 ? `${lista[0].id_cotizacion} pasó a Sin respuesta` : `${n} cotizaciones pasaron a Sin respuesta`, "ok", { texto: "Deshacer", fn: () => {
      previas.forEach((p) => { p.c.etapa = p.etapa; p.c.proximo_seguimiento = p.prox; if (p.cierre) p.c.fecha_cierre = p.cierre; else delete p.c.fecha_cierre; });
      for (let i = db.t.actividades.length - 1; i >= 0; i--) if (notas.has(db.t.actividades[i])) db.t.actividades.splice(i, 1);
      db.cambio(); db.guardar("actividades"); db.guardar("cotizaciones"); CRM.refrescarMenu(); repintar();
      u.aviso(n === 1 ? "Listo, se reabrió" : "Listo, se reabrieron");
    } });
  }

  /* Mensaje de seguimiento listo para WhatsApp. */
  function mensajeSeguimiento(c) {
    const l = db.lineasCot(c.id_cotizacion);
    const pieza = l[0] ? l[0].descripcion_documento.toLowerCase() + (l.length > 1 ? ` y ${l.length - 1} partida${l.length > 2 ? "s" : ""} más` : "") : "las refacciones que nos pidió";
    const saludo = c.atencion && !/^(publico|mostrador)/i.test(c.atencion) ? `Hola, ${c.atencion.split(" ")[0]}` : "Hola";
    return `${saludo}, buen día. Le escribo de CARDIEL por la cotización ${c.id_cotizacion} de ${pieza}, por ${u.mxn(db.totalCot(c))} más IVA. ¿Tuvieron oportunidad de revisarla? Si necesitan ajustar precio, marca o cantidades, con gusto lo vemos. Saludos, ${CRM.usuario().nombre.split(" ")[0]}.`;
  }

  /* Detalle de una ficha de seguimiento: aquí sí se ven todos los datos y las acciones. */
  function detalle(c, esRescate, { repintar, cerrar }) {
    if (!c) return;
    const l = db.lineasCot(c.id_cotizacion);
    const d = u.dias(db.ultimaActividad(c));
    const contacto = db.por("contactos", "id_cliente", c.id_cliente).find((x) => x.telefono);
    const tel = contacto ? contacto.telefono.replace(/\D/g, "") : "";
    const wa = tel ? `https://wa.me/${tel.length === 10 ? "52" + tel : tel}?text=${encodeURIComponent(mensajeSeguimiento(c))}` : "";
    const dato = (ico, etiqueta, valor, extra = "") => `<li><span class="ico-dato">${I(ico, 17)}</span><div><small>${etiqueta}</small><b>${valor}</b>${extra}</div></li>`;
    const m = u.modal({
      titulo: db.nombreCliente(c.id_cliente), ancho: 520,
      cuerpo: `<ul class="detalle-ficha">
        ${dato("cotizacion", db.etapa(c.etapa).t, `${c.id_cotizacion} · ${u.fFecha(c.fecha)}`, ` <a href="#/cotizaciones/${c.id_cotizacion}" data-abrir>Abrir ${I("flecha", 13)}</a>`)}
        ${dato("pieza", l.length === 1 ? "Qué pidió" : `Qué pidió · ${l.length} partidas`, u.esc(l[0] ? l[0].descripcion_documento : "Sin partidas"), l.length > 1 ? `<span>${l.slice(1, 3).map((x) => u.esc(x.descripcion_documento)).join(" · ")}${l.length > 3 ? " · …" : ""}</span>` : "")}
        ${db.totalCot(c) ? dato("dinero", "Total sin IVA", u.mxn(db.totalCot(c))) : ""}
        ${dato(c.proximo_seguimiento ? "calendario" : "reloj", c.proximo_seguimiento ? "Seguimiento programado" : "Sin movimiento", c.proximo_seguimiento ? u.fFecha(c.proximo_seguimiento) : `${d} días`, `<span>Último movimiento ${u.relativo(db.ultimaActividad(c))}</span>`)}
        ${c.atencion || contacto ? dato("usuario", "Atención", u.esc(c.atencion || contacto.nombre), contacto ? `<span><a href="tel:${u.esc(contacto.telefono)}">${u.esc(contacto.telefono)}</a></span>` : "") : ""}
      </ul>
      <div class="detalle-mensaje"><button type="button" class="btn btn-sec btn-s" data-copiar-msj>${I("copiar", 15)}Copiar mensaje de seguimiento</button>${wa ? `<a class="btn btn-sec btn-s" href="${wa}" target="_blank" rel="noopener">${I("externo", 15)}Abrir WhatsApp</a>` : ""}</div>`,
      acciones: [
        esRescate ? { texto: "Marcar sin respuesta", fn: () => cerrar([c]) } : { texto: "Cerrar" },
        { texto: "Registrar seguimiento", clase: "btn-pri", icono: "nota", fn: () => { setTimeout(() => CRM.seguimiento(c.id_cotizacion, repintar), 180); } },
      ],
    });
    u.$("[data-copiar-msj]", m.el).addEventListener("click", () => u.copiar(mensajeSeguimiento(c), "Mensaje copiado. Pégalo en WhatsApp."));
    u.$("[data-abrir]", m.el).addEventListener("click", () => m.cerrar());
  }

  function stat(titulo, valor, sub, extra = "") {
    return `<div class="stat"><small>${titulo}</small><b>${valor}</b><span>${sub}</span>${extra}</div>`;
  }

  /* Ventana para registrar un seguimiento (se usa en Inicio, tablero y editor). */
  CRM.seguimiento = (idCot, alTerminar) => {
    const c = db.cotizacion(idCot);
    if (!c) return;
    const sugerida = c.etapa === "cotizada" ? "seguimiento" : c.etapa === "prospeccion" ? "diagnostico" : db.etapa(c.etapa).id;
    u.modal({
      titulo: `Seguimiento · ${c.id_cotizacion} · ${db.nombreCliente(c.id_cliente)}`, ancho: 560,
      cuerpo: `<div class="campos">
        <div class="campo c-12"><label>¿Qué pasó?</label><textarea name="texto" data-dictado placeholder="Ej. Llamé a compras; esperan autorización de OC el viernes."></textarea></div>
        <div class="campo"><label>Nueva etapa</label><select name="etapa" data-nativo>${u.opciones(db.ETAPAS.map((e) => ({ v: e.id, t: e.fase === "cierre" ? `Cierre · ${e.t}` : e.t })), sugerida)}</select></div>
        <div class="campo"><label>Próximo seguimiento</label><input type="date" name="proximo" value="${u.iso(new Date(Date.now() + 3 * 864e5))}"></div>
        <div class="campo c-12 oculto" id="campo-motivo"><label>Motivo de pérdida</label>${u.motivos("motivo", c.motivo_perdida)}</div>
      </div>`,
      alAbrir: (m) => {
        const sel = u.$("[name=etapa]", m);
        const ver = () => u.$("#campo-motivo", m).classList.toggle("oculto", sel.value !== "perdida");
        sel.addEventListener("change", ver); ver();
        u.ligarMotivos(m);
      },
      acciones: [{ texto: "Cancelar" }, { texto: "Guardar seguimiento", clase: "btn-pri", icono: "check", fn: (m) => {
        const f = u.leerForm(m);
        if (f.etapa === "perdida" && !f.motivo) { u.aviso("Indica el motivo de pérdida", "error"); return false; }
        const antes = c.etapa;
        c.etapa = f.etapa;
        c.motivo_perdida = f.etapa === "perdida" ? f.motivo : null;
        if (antes !== f.etapa) CRM.alCambiarEtapa(c, antes);
        c.proximo_seguimiento = db.etapa(f.etapa).abierta ? f.proximo : null;
        db.registrarActividad({ tipo: f.etapa === "ganada" ? "ganada" : f.etapa === "perdida" ? "perdida" : "nota", id_cotizacion: c.id_cotizacion, id_cliente: c.id_cliente,
          texto: f.texto || (antes !== f.etapa ? `Cambió a ${db.etapa(f.etapa).t}` : "Seguimiento registrado") + (f.etapa === "perdida" ? ` (${f.motivo})` : "") });
        db.guardar("cotizaciones");
        u.aviso("Seguimiento guardado");
        CRM.refrescarMenu();
        if (alTerminar) alTerminar();
      } }],
    });
  };
})(window.CRM);
