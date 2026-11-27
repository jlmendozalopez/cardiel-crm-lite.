/* Lectura de Excel (.xlsx) y CSV sin librerías: devuelve las filas de la primera hoja como arreglos.
   El .xlsx es un ZIP; se descomprime con DecompressionStream (Chrome / Edge). */
(function (CRM) {
  "use strict";

  async function inflar(datos, metodo) {
    if (metodo === 0) return datos;
    if (!("DecompressionStream" in window)) throw new Error("Este navegador no puede leer Excel. Usa Chrome o Edge, o guarda el archivo como CSV.");
    const s = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }

  async function abrirZip(buf) {
    const b = new Uint8Array(buf), dv = new DataView(buf), dec = new TextDecoder();
    let fin = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
    if (fin < 0) throw new Error("El archivo no es un Excel válido (.xlsx). Si es .xls viejo, guárdalo como .xlsx o CSV.");
    const n = dv.getUint16(fin + 10, true);
    let p = dv.getUint32(fin + 16, true);
    const ent = {};
    for (let k = 0; k < n; k++) {
      const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
      const ln = dv.getUint16(p + 28, true), le = dv.getUint16(p + 30, true), lc = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      ent[dec.decode(b.subarray(p + 46, p + 46 + ln))] = { metodo, tam, off };
      p += 46 + ln + le + lc;
    }
    return async (nombre) => {
      const e = ent[nombre];
      if (!e) return null;
      const ini = e.off + 30 + dv.getUint16(e.off + 26, true) + dv.getUint16(e.off + 28, true);
      return dec.decode(await inflar(b.slice(ini, ini + e.tam), e.metodo));
    };
  }

  const columna = (ref) => { let n = 0; for (const ch of ref.replace(/[0-9]+/g, "")) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

  function leerCSV(txt) {
    const primera = txt.split(/\r?\n/)[0] || "";
    const sep = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : ",";
    return txt.split(/\r?\n/).filter((l) => l.trim()).map((l) => {
      const r = []; let cur = "", q = false;
      for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { r.push(cur); cur = ""; } else cur += ch; }
      r.push(cur);
      return r.map((x) => x.trim());
    });
  }

  CRM.leerExcel = async (archivo) => {
    if (/\.(csv|txt)$/i.test(archivo.name)) return leerCSV(await archivo.text());
    const leer = await abrirZip(await archivo.arrayBuffer());
    const xml = (s) => new DOMParser().parseFromString(s, "application/xml");
    const ss = await leer("xl/sharedStrings.xml");
    const textos = ss ? [...xml(ss).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((x) => x.textContent).join("")) : [];
    let ruta = "xl/worksheets/sheet1.xml";
    const wb = await leer("xl/workbook.xml"), rels = await leer("xl/_rels/workbook.xml.rels");
    if (wb && rels) {
      const s1 = xml(wb).getElementsByTagName("sheet")[0];
      const rid = s1 && (s1.getAttribute("r:id") || s1.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id"));
      const rel = [...xml(rels).getElementsByTagName("Relationship")].find((r) => r.getAttribute("Id") === rid);
      if (rel) ruta = "xl/" + rel.getAttribute("Target").replace(/^\/?xl\//, "").replace(/^\//, "");
    }
    const hoja = await leer(ruta);
    if (!hoja) throw new Error("No encontré la hoja de cálculo dentro del archivo.");
    const filas = [];
    for (const r of xml(hoja).getElementsByTagName("row")) {
      const fila = [];
      for (const c of r.getElementsByTagName("c")) {
        const t = c.getAttribute("t"), v = c.getElementsByTagName("v")[0];
        let val = t === "inlineStr" ? [...c.getElementsByTagName("t")].map((x) => x.textContent).join("") : v ? v.textContent : "";
        if (t === "s") val = textos[Number(val)] ?? "";
        fila[columna(c.getAttribute("r") || "A")] = val;
      }
      filas.push(Array.from(fila, (x) => x ?? ""));
    }
    return filas;
  };

  /* Número de serie de Excel o texto (dd/mm/aaaa, aaaa-mm-dd) → AAAA-MM-DD. */
  CRM.fechaExcel = (v) => {
    if (v === null || v === undefined || v === "") return null;
    const s = String(v).trim();
    if (/^[0-9]{4,5}(\.[0-9]+)?$/.test(s)) return new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5).toISOString().slice(0, 10);
    const m = s.match(/^([0-9]{1,2})[/.-]([0-9]{1,2})[/.-]([0-9]{2,4})$/);
    if (m) return `${m[3].length === 2 ? "20" + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    return /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.test(s) ? s.slice(0, 10) : null;
  };
})(window.CRM);
