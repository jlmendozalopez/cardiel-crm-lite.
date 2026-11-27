/* Actualización de datos (versión 2 · Etapa 1 de la encuesta).
   Corre al cargar: si los datos (semilla, navegador o carpeta) son de una versión anterior, agrega lo nuevo
   sin borrar nada. Todo lo que se genera aquí es de DEMOSTRACIÓN (precios, existencias, canales, prospectos). */
(function (CRM) {
  "use strict";
  const u = CRM.u, db = CRM.db;
  const VERSION = 3;

  /* Versión 3: José Luis Barrera es el dueño (Director General), no el gerente. */
  function v3(t) {
    const jl = t.usuarios.find((x) => x.id_usuario === "US02" || /barrera/i.test(x.nombre || ""));
    if (jl && (!jl.puesto || /gerencia/i.test(jl.puesto))) jl.puesto = "Director General";
  }

  /* Número estable a partir de un texto: los datos de demostración salen iguales en cada equipo. */
  const h = (s) => { let x = 2166136261; for (const ch of String(s)) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); } return (x >>> 0); };
  const masDias = (iso, n) => { const d = u.fecha(iso) || u.hoy(); return u.iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)); };

  db.migrar = function () {
    const t = db.t;
    t.config = t.config || {};
    const actual = t.config.version_esquema || 1;
    if (actual >= VERSION) return false;
    if (actual === 2) { v3(t); t.config.version_esquema = VERSION; db.cambio(); return true; }
    const hoy = u.hoyISO();
    const cats = (t.config.catalogos = t.config.catalogos || {});

    /* 1. Usuarios y roles (quién ve qué). */
    const usuarios = [
      { id_usuario: "US01", nombre: "Dulce Belen Arias", rol: "Ventas", puesto: "Ejecutiva de ventas · Remolques", linea: "Remolques y dollies" },
      { id_usuario: "US02", nombre: "Jose Luis Barrera B", rol: "Dirección", puesto: "Director General" },
      { id_usuario: "US03", nombre: "Efren Sanchez", rol: "Ventas", puesto: "Ejecutivo de ventas · Diésel", linea: "Diésel / tracto" },
      { id_usuario: "US04", nombre: "Felipe Molina Vega", rol: "Compras", puesto: "Compras" },
      { id_usuario: "US05", nombre: "Diana Jacinto", rol: "Marketing", puesto: "Marketing y contenido" },
      { id_usuario: "US06", nombre: "Viridiana", rol: "Administración", puesto: "Facturación y cobranza" },
    ];
    for (const nu of usuarios) {
      const ex = t.usuarios.find((x) => x.id_usuario === nu.id_usuario || u.norm(x.nombre) === u.norm(nu.nombre));
      if (ex) { if (!ex.linea && nu.linea) ex.linea = nu.linea; if (!ex.rol) ex.rol = nu.rol; }
      else t.usuarios.push(nu);
    }

    /* 2. Etapas: «Solicitud» ahora es «Diagnóstico / levantamiento». */
    t.cotizaciones.forEach((c) => { if (c.etapa === "solicitud") c.etapa = "diagnostico"; });

    /* 3. Canal por el que llegó cada cliente y cada solicitud (para medir campañas después). */
    cats.canal = cats.canal || ["Cliente recurrente", "WhatsApp", "Llamada directa", "Recomendación", "Correo", "Visita a base", "Facebook", "LinkedIn", "Página web"];
    const canalDemo = (k) => { const r = h(k) % 100; return r < 55 ? "Cliente recurrente" : r < 75 ? "WhatsApp" : r < 90 ? "Llamada directa" : r < 97 ? "Recomendación" : "Correo"; };
    t.cotizaciones.forEach((c) => { if (!c.canal) c.canal = canalDemo(c.id_cotizacion); });
    t.clientes.forEach((c) => {
      if (!c.canal) c.canal = ["Recomendación", "Llamada directa", "Visita a base", "WhatsApp"][h(c.id_cliente) % 4];
      if (!c.codigo_cotizacion) c.codigo_cotizacion = "cardiel";
    });

    /* 4. Fechas para medir tiempos: cuándo llegó la solicitud (0 a 3 días antes de cotizar). */
    t.cotizaciones.forEach((c) => { if (!c.fecha_solicitud && c.fecha) c.fecha_solicitud = masDias(c.fecha, -(h("s" + c.id_cotizacion) % 4)); });

    /* 5. Catálogo: línea de negocio, compatibilidad camión / motor (leída de la aplicación), existencia de demostración. */
    const RE_CAMION = /(Cascadia(?: (?:113|116|125|126)\b)?|Columbia|Century Class|Coronado|M2(?: 106)?|Western Star(?: \w+)?|Kenworth T\d{3}|International \w+)/gi;
    const RE_MOTOR = /\b(DD1[356]|X1[25]|ISX\d*|ISB|MX-?13|PX-?[68])\b/gi;
    const TIPO = [[/FILTROS? DE AIRE/, "Aire"], [/FILTROS? DE ACEITE/, "Aceite"], [/FILTROS? DE COMBUSTIBLE/, "Combustible"], [/FILTROS? DE AGUA/, "Agua / refrigerante"]];
    t.productos.forEach((p) => {
      if (!p.linea) p.linea = db.linea(p);
      if (!p.camiones && p.aplicacion) p.camiones = [...new Set((p.aplicacion.match(RE_CAMION) || []).map((x) => x.replace(/\s+/g, " ").trim()))];
      if (!p.motores && p.aplicacion) p.motores = [...new Set((p.aplicacion.match(RE_MOTOR) || []).map((x) => x.toUpperCase().replace("-", "")))];
      if (!p.tipo_aplicacion) { const m = TIPO.find(([re]) => re.test(p.descripcion_original || "")); if (m) p.tipo_aplicacion = m[1]; }
      if (p.existencia === undefined) { const r = h("e" + p.id_producto) % 100; p.existencia = r < 25 ? 0 : r < 40 ? null : (r % 18) + 1; p.existencia_fecha = p.existencia === null ? null : hoy; }
    });

    /* 6. Tabla de precios (demostración): sale del precio de lista, con vigencias variadas para ver los avisos. */
    if (!t.precios.length) {
      let n = 0;
      t.productos.forEach((p) => {
        if (!(p.precio_lista > 0)) return;
        const r = h("p" + p.id_producto) % 100;
        if (r >= 96) return; // unas cuantas sin precio
        const hasta = r < 70 ? masDias(hoy, 30 + (r % 90)) : r < 85 ? masDias(hoy, 2 + (r % 12)) : masDias(hoy, -(1 + (r % 40)));
        t.precios.push({ id_precio: "PR" + String(++n).padStart(4, "0"), id_producto: p.id_producto, precio: p.precio_lista, moneda: "MXN",
          vigente_desde: masDias(hoy, -60), vigente_hasta: hasta, promocion_pct: r % 13 === 0 ? 10 : r % 17 === 0 ? 5 : 0,
          nota: "Precio de demostración (tomado del precio de lista)", actualizado_por: "Jose Luis Barrera B", actualizado_en: masDias(hoy, -60) });
      });
    }
    t.config.dias_aviso_precio = t.config.dias_aviso_precio || 15;
    t.config.tipo_cambio = t.config.tipo_cambio || 18.2;

    /* 7. Glosario regional: ejemplos para arrancar; ventas agrega los reales. */
    if (!t.glosario.length) {
      const buscar = (re) => (t.productos.find((p) => p.activo !== false && re.test(p.descripcion_original || "")) || {}).id_producto || null;
      const g = [
        ["ojo de tiro", "ojillo", "General", buscar(/OJILLO/)],
        ["fuelle", "bolsa de aire", "General", buscar(/BOLSAS? DE AIRE PARA SUSP/)],
        ["papalote", "patín", "Por confirmar con ventas", null],
        ["percha", "soporte de cabina trasero", "Por confirmar con ventas", null],
      ];
      g.forEach(([termino, equivale_a, region, id_producto], i) => t.glosario.push({ id_termino: "GL" + String(i + 1).padStart(3, "0"), termino, equivale_a, region, id_producto, nota: "Ejemplo inicial", capturado_por: "Sistema", fecha: hoy }));
    }

    /* 8. Prospectos y diagnósticos de ejemplo para que el tablero muestre el proceso completo. */
    if (!t.cotizaciones.some((c) => c.etapa === "prospeccion")) {
      const prod = (re) => t.productos.find((p) => p.activo !== false && re.test(p.descripcion_original || ""));
      const ejemplos = [
        { nombre: "Logística Andina del Norte", canal: "WhatsApp", pide: /FILTROS DE ACEITE/, dias: 1, etapa: "prospeccion", atencion: "Raúl Medina" },
        { nombre: "Fletes Río Lerma", canal: "Llamada directa", pide: /BALATAS/, dias: 3, etapa: "prospeccion", atencion: "Compras" },
        { nombre: "Transportes Sierra Gorda", canal: "Recomendación", pide: /OJILLO/, dias: 6, etapa: "prospeccion", atencion: "Ing. Laura Pérez" },
        { nombre: "Refrigerados Valle Verde", canal: "Visita a base", pide: /BOLSAS DE AIRE/, dias: 9, etapa: "prospeccion", atencion: "Taller" },
        { cliente: "C005", canal: "Cliente recurrente", pide: /AMORTIGUADOR/, dias: 2, etapa: "diagnostico" },
        { cliente: "C007", canal: "WhatsApp", pide: /TAMBOR/, dias: 4, etapa: "diagnostico" },
        { cliente: "C006", canal: "Correo", pide: /FAN CLUTCH/, dias: 5, etapa: "diagnostico" },
      ];
      ejemplos.forEach((e) => {
        let idc = e.cliente;
        if (!idc) {
          const existe = t.clientes.find((c) => u.norm(c.nombre_cliente) === u.norm(e.nombre));
          idc = existe ? existe.id_cliente : u.siguienteId(t.clientes, "id_cliente", "C", 3);
          if (!existe) t.clientes.push({ id_cliente: idc, nombre_cliente: e.nombre, activo: true, es_prospecto: true, canal: e.canal, codigo_cotizacion: "cardiel", nota: "Prospecto de demostración" });
        }
        const p = prod(e.pide);
        const fecha = masDias(hoy, -e.dias);
        const id = u.siguienteId(t.cotizaciones, "id_cotizacion", "COT", 4);
        t.cotizaciones.push({ id_cotizacion: id, fecha, fecha_solicitud: fecha, creado_en: fecha, id_cliente: idc, atencion: e.atencion || null, base: null, unidad_tipo: "REFACCION",
          etapa: e.etapa, canal: e.canal, origen: "Demostración", vendedor: p && db.linea(p) === "Diésel / tracto" ? "Efren Sanchez" : "Dulce Belen Arias",
          elaboro: null, autorizo: "Jose Luis Barrera B", condiciones_pago: "30 días de crédito", vigencia: (cats.vigencia || [])[0] || null, moneda: "MXN",
          proximo_seguimiento: masDias(hoy, 1), total_sin_iva: 0, notas: e.etapa === "prospeccion" ? "Se interesó; falta confirmar si quiere cotización." : "Pidió cotizar. Confirmar unidad y cantidad." });
        if (p) t.detalle_cotizacion.push({ id_detalle: u.siguienteId(t.detalle_cotizacion, "id_detalle", "DCOT", 4), id_cotizacion: id, id_producto: p.id_producto,
          descripcion_documento: p.descripcion_original, cantidad: 1 + (h(id) % 4), precio_unitario: 0, materiales: null, mano_obra: 0, subtotal: 0, moneda: "MXN", numero_parte_catalogo: p.numero_parte_fabricante || p.no_parte_cardiel });
        t.actividades.push({ id_actividad: u.siguienteId(t.actividades, "id_actividad", "A", 5), fecha, usuario: "Diana Jacinto", tipo: "nota", id_cotizacion: id, id_cliente: idc,
          texto: e.etapa === "prospeccion" ? `Prospecto registrado (llegó por ${e.canal})` : `Solicitud de cotización (llegó por ${e.canal})` });
      });
    }

    v3(t);
    t.config.version_esquema = VERSION;
    db.cambio();
    return true;
  };
})(window.CRM);
