(() => {
  "use strict";
  const KEY = "album_dijes_tengo";
  const $ = id => document.getElementById(id);

  let dijes = [];
  let tengo = new Set();
  let filtroEstado = null;      // null | "tengo" | "falta"
  let consulta = "";
  let lista = [];               // dijes filtrados
  let vista = 0;                // índice de spread (escritorio) o página (celular)
  let animando = false;

  // ---------- almacenamiento por dispositivo ----------
  function cargar() {
    try { tengo = new Set(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch (e) { tengo = new Set(); }
  }
  function guardar() {
    try { localStorage.setItem(KEY, JSON.stringify([...tengo])); } catch (e) {}
    subir();
  }

  // ---------- cuenta y sincronización entre dispositivos ----------
  const KEY_VINC = "album_dijes_vinculado";
  let subirT;
  function subir() {
    if (!window.Sync || !Sync.user) return;
    clearTimeout(subirT);
    subirT = setTimeout(() => Sync.push([...tengo]).catch(() => toast("No pude guardar en la nube. Se reintenta con el próximo cambio.")), 500);
  }
  function reemplazar(nuevo) {
    tengo = new Set(nuevo);
    try { localStorage.setItem(KEY, JSON.stringify([...tengo])); } catch (e) {}
    actualizarProgreso();
    if ($("album").classList.contains("activa")) { filtrar(); pintar(); }
  }
  async function sincronizar() {
    if (!Sync.user) return;
    try {
      const remoto = await Sync.pull();
      let vinc = null; try { vinc = localStorage.getItem(KEY_VINC); } catch (e) {}
      if (remoto === null) { await Sync.push([...tengo]); }
      else if (vinc !== Sync.user.id) {          // primera vez en este aparato: unir lo local con lo de la nube
        const unido = new Set([...remoto, ...tengo]);
        reemplazar(unido);
        await Sync.push([...unido]);
      } else if (JSON.stringify([...remoto].sort()) !== JSON.stringify([...tengo].sort())) {
        reemplazar(remoto);                       // la nube manda
      }
      try { localStorage.setItem(KEY_VINC, Sync.user.id); } catch (e) {}
    } catch (e) { /* sin conexión: sigue con lo local */ }
  }
  function etiquetaCuenta() {
    const b = $("btnCuenta");
    b.textContent = Sync.user ? `☁ ${Sync.user.email} · Salir` : "☁ Iniciar sesión";
    b.title = Sync.user ? "Tu progreso se guarda en la nube" : "Ingresá para sincronizar entre aparatos";
  }
  async function iniciarCuenta() {
    if (!window.Sync || !Sync.enabled) return;
    $("btnCuenta").hidden = false;
    try { await Sync.init(); } catch (e) {}
    etiquetaCuenta();
    Sync.onChange(() => { etiquetaCuenta(); sincronizar(); });
    sincronizar();
    $("btnCuenta").onclick = async () => {
      if (Sync.user) {
        if (confirm("¿Cerrar sesión? Tu progreso queda guardado en la nube y en este aparato.")) {
          await Sync.salir(); try { localStorage.removeItem(KEY_VINC); } catch (e) {}
          etiquetaCuenta();
        }
      } else { $("cError").hidden = true; $("modal").hidden = false; $("cEmail").focus(); }
    };
    $("cCerrar").onclick = () => { $("modal").hidden = true; };
    $("modal").addEventListener("click", e => { if (e.target.id === "modal") $("modal").hidden = true; });
    const ir = async crear => {
      const em = $("cEmail").value.trim(), pw = $("cPass").value;
      if (!em || pw.length < 6) { $("cError").textContent = "Completá el email y una contraseña de al menos 6 caracteres."; $("cError").hidden = false; return; }
      $("cError").hidden = true;
      try {
        await (crear ? Sync.crear(em, pw) : Sync.entrar(em, pw));
        $("modal").hidden = true; $("cPass").value = "";
        etiquetaCuenta(); await sincronizar();
        toast("¡Listo! Tu progreso ya se guarda en la nube ☁");
      } catch (e) { $("cError").textContent = e.message; $("cError").hidden = false; }
    };
    $("formCuenta").addEventListener("submit", e => { e.preventDefault(); ir(false); });
    $("cCrear").onclick = () => ir(true);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) sincronizar(); });
  }

  // ---------- utilidades ----------
  const doble = () => window.matchMedia("(min-width:900px)").matches;
  const porPagina = 6;
  const porVista = () => (doble() ? 12 : 6);
  const totalVistas = () => Math.max(1, Math.ceil(lista.length / porVista()));

  function norm(s) {
    return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  }

  // ---------- búsqueda ----------
  const reNum = /^(?:n\s*[º°o.]?\s*|#)?(\d{1,3})\s*(-?\s*bis|[a-z])?$/;
  function coincide(d, q) {
    if (!q) return true;
    const m = reNum.exec(q);
    if (m) {
      const base = parseInt(m[1], 10);
      const dm = /^(\d+)(.*)$/.exec(d.n);
      if (dm && parseInt(dm[1], 10) === base) {
        if (!m[2]) return true;
        const suf = m[2].replace(/[\s-]/g, "");
        return norm(dm[2].replace(/[\s-]/g, "")) === suf;
      }
      // si era solo número, no buscar también en nombres
      if (!m[2] && /^\d/.test(q)) return false;
    }
    const nombre = norm(d.nombre);
    return q.split(/\s+/).every(p => nombre.includes(p));
  }

  function filtrar() {
    const q = norm(consulta);
    lista = dijes.filter(d => {
      if (filtroEstado === "tengo" && !tengo.has(d.n)) return false;
      if (filtroEstado === "falta" && tengo.has(d.n)) return false;
      return coincide(d, q);
    });
  }

  // ---------- dibujo ----------
  function crearCarta(d) {
    const c = document.createElement("div");
    c.className = "carta" + (tengo.has(d.n) ? " tengo" : "");
    c.dataset.n = d.n;
    c.innerHTML =
      `<span class="nro">N° ${d.n}</span><span class="insignia">✦</span>` +
      `<div class="foto"><img loading="lazy" alt="" src="imagenes/${d.n}.webp"></div>` +
      `<div class="nom"></div>` +
      `<button class="pastilla" type="button"></button>`;
    c.querySelector(".nom").textContent = d.nombre;
    c.querySelector("img").alt = d.nombre;
    const b = c.querySelector(".pastilla");
    b.textContent = tengo.has(d.n) ? "✓ Lo tengo" : "Lo tengo";
    b.addEventListener("click", () => alternar(d, c));
    return c;
  }

  function contenidoPagina(items, numero) {
    const f = document.createDocumentFragment();
    const cont = document.createElement("div");
    cont.className = "pagina-cont";
    if (!items.length) {
      const v = document.createElement("div");
      v.className = "vacio";
      v.textContent = lista.length ? "" : "No encontré dijes con esos filtros ✦";
      cont.appendChild(v);
    } else items.forEach(d => cont.appendChild(crearCarta(d)));
    f.appendChild(cont);
    const p = document.createElement("div");
    p.className = "num-pag";
    p.textContent = items.length ? `— ${numero} —` : "";
    f.appendChild(p);
    return f;
  }

  function itemsDe(v, lado) {      // lado 0 izq, 1 der
    const base = v * porVista() + (doble() ? lado * porPagina : 0);
    return lista.slice(base, base + porPagina);
  }
  function numeroDe(v, lado) {
    return doble() ? v * 2 + lado + 1 : v + 1;
  }

  function pintarLado(el, v, lado) {
    el.replaceChildren(contenidoPagina(itemsDe(v, lado), numeroDe(v, lado)));
  }

  function pintar() {
    vista = Math.min(vista, totalVistas() - 1);
    pintarLado($("pagIzq"), vista, 0);
    if (doble()) pintarLado($("pagDer"), vista, 1); else $("pagDer").replaceChildren();
    actualizarPie();
  }

  function actualizarPie() {
    const t = totalVistas();
    $("prev").disabled = vista <= 0;
    $("next").disabled = vista >= t - 1;
    let txt;
    if (!lista.length) txt = "Sin resultados";
    else if (doble()) {
      const a = vista * 2 + 1, b = Math.min(vista * 2 + 2, Math.ceil(lista.length / porPagina));
      txt = a === b ? `Página ${a}` : `Páginas ${a}–${b}`;
      txt += ` de ${Math.ceil(lista.length / porPagina)} · ${lista.length} dijes`;
    } else txt = `Página ${vista + 1} de ${t} · ${lista.length} dijes`;
    $("pie").textContent = txt;
  }

  function actualizarProgreso() {
    const n = tengo.size, t = dijes.length;
    $("progresoTxt").innerHTML = `Tenés <b>${n}</b> de <b>${t}</b> dijes`;
    $("barraRell").style.width = (t ? (n / t) * 100 : 0) + "%";
    $("nTengo").textContent = n;
    $("nFalta").textContent = t - n;
    $("chipTengo").classList.toggle("on", filtroEstado === "tengo");
    $("chipFalta").classList.toggle("on", filtroEstado === "falta");
  }

  // ---------- acciones ----------
  let toastT;
  function toast(msg) {
    const t = $("toast");
    t.textContent = msg;
    t.classList.add("ver");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("ver"), 2400);
  }

  function alternar(d, carta) {
    if (tengo.has(d.n)) {
      tengo.delete(d.n);
      toast(`Quitaste el dije N° ${d.n} · ${d.nombre}`);
    } else {
      tengo.add(d.n);
      toast(`¡Genial! Ya tenés el dije N° ${d.n} · ${d.nombre} ✨`);
    }
    guardar();
    actualizarProgreso();
    if (filtroEstado) {          // la lista cambia: refrescar manteniendo la posición
      filtrar();
      pintar();
    } else {
      const on = tengo.has(d.n);
      carta.classList.toggle("tengo", on);
      carta.querySelector(".pastilla").textContent = on ? "✓ Lo tengo" : "Lo tengo";
    }
  }

  function aplicar(reset) {
    filtrar();
    if (reset) vista = 0;
    actualizarProgreso();
    pintar();
  }

  function setFiltro(f) {
    filtroEstado = filtroEstado === f ? null : f;
    aplicar(true);
  }

  // ---------- paso de página ----------
  function ir(dir) {
    if (animando) return;
    const nuevo = vista + dir;
    if (nuevo < 0 || nuevo >= totalVistas()) return;
    animando = true;
    const hoja = $("hoja");
    const dur = 280;

    if (!doble()) {   // celular: deslizar la página
      const p = $("pagIzq");
      const sale = p.animate([{opacity: 1, transform: "translateX(0)"},
        {opacity: 0, transform: `translateX(${-dir * 40}px)`}], {duration: 140, easing: "ease-in"});
      sale.onfinish = () => {
        vista = nuevo;
        pintar();
        p.animate([{opacity: 0, transform: `translateX(${dir * 40}px)`},
          {opacity: 1, transform: "translateX(0)"}], {duration: 160, easing: "ease-out"}).onfinish = () => { animando = false; };
      };
      return;
    }

    const libro = $("libro");
    const izq = $("pagIzq"), der = $("pagDer");
    const aband = dir > 0 ? der : izq;          // página que gira
    const fuente = aband;
    hoja.className = "hoja" + (dir > 0 ? "" : " izq");
    hoja.style.display = "block";
    hoja.replaceChildren(...[...fuente.cloneNode(true).childNodes]);
    hoja.classList.add("pagina");
    hoja.style.flexDirection = "column";
    // ajustar tamaño de la hoja al de la página
    const r = fuente.getBoundingClientRect(), lr = libro.getBoundingClientRect();
    hoja.style.width = r.width + "px";
    hoja.style.left = dir > 0 ? (r.left - lr.left) + "px" : "0";
    hoja.style.right = "auto";
    if (dir < 0) hoja.style.left = (r.left - lr.left - 2) + "px";

    vista = nuevo;
    // debajo de la hoja ya queda la página nueva del mismo lado
    pintarLado(aband, vista, dir > 0 ? 1 : 0);
    const a1 = hoja.animate([{transform: "scaleX(1)"}, {transform: "scaleX(0)"}],
      {duration: dur / 2 + 20, easing: "ease-in"});
    a1.onfinish = () => {
      // ahora aparece el otro lado nuevo, girando hacia su lugar
      const otro = dir > 0 ? izq : der;
      const lado = dir > 0 ? 0 : 1;
      const tmp = document.createElement("div");
      tmp.className = "pagina";
      tmp.append(contenidoPagina(itemsDe(vista, lado), numeroDe(vista, lado)));
      hoja.className = "hoja" + (dir > 0 ? " izq" : "");
      hoja.classList.add("pagina");
      hoja.replaceChildren(...tmp.childNodes);
      const ro = otro.getBoundingClientRect();
      hoja.style.width = ro.width + "px";
      hoja.style.left = (ro.left - lr.left) + "px";
      hoja.style.transformOrigin = dir > 0 ? "right center" : "left center";
      const a2 = hoja.animate([{transform: "scaleX(0)"}, {transform: "scaleX(1)"}],
        {duration: dur / 2 + 20, easing: "ease-out"});
      a2.onfinish = () => {
        pintarLado(otro, vista, lado);
        hoja.style.display = "none";
        hoja.replaceChildren();
        hoja.removeAttribute("style");
        actualizarPie();
        animando = false;
      };
    };
  }

  // ---------- portada ----------
  function portada() {
    const med = $("medallones");
    ["013", "015", "021", "022", "019"].forEach(n => {
      if (!dijes.find(d => d.n === n)) return;
      const m = document.createElement("div");
      m.className = "med";
      m.innerHTML = `<img alt="" src="imagenes/${n}.webp">`;
      med.appendChild(m);
    });
    $("subPortada").textContent = `${dijes.length} dijes para coleccionar`;
  }

  function mostrar(id) {
    document.querySelectorAll(".pantalla").forEach(p => p.classList.toggle("activa", p.id === id));
  }

  // ---------- inicio ----------
  async function init() {
    cargar();
    try {
      dijes = await (await fetch("dijes.json")).json();
    } catch (e) {
      document.body.innerHTML = "<p style='padding:30px;font-family:sans-serif'>No pude cargar el álbum. Abrilo desde un servidor (Vercel) y no como archivo suelto.</p>";
      return;
    }
    portada();
    $("btnAbrir").onclick = () => { mostrar("album"); aplicar(true); };
    $("btnInicio").onclick = () => mostrar("portada");
    $("prev").onclick = () => ir(-1);
    $("next").onclick = () => ir(1);
    $("chipTengo").onclick = () => setFiltro("tengo");
    $("chipFalta").onclick = () => setFiltro("falta");
    const inp = $("buscar");
    inp.addEventListener("input", () => {
      consulta = inp.value;
      $("limpiar").hidden = !consulta;
      aplicar(true);
    });
    $("limpiar").onclick = () => { inp.value = ""; consulta = ""; $("limpiar").hidden = true; aplicar(true); inp.focus(); };
    document.addEventListener("keydown", e => {
      const escribiendo = document.activeElement === inp;
      if (e.key === "Escape") {
        if (consulta) { $("limpiar").click(); }
        else if ($("album").classList.contains("activa")) mostrar("portada");
        return;
      }
      if (escribiendo || !$("album").classList.contains("activa")) return;
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    });
    let modo = doble();
    window.addEventListener("resize", () => {
      if (doble() !== modo) { modo = doble(); vista = 0; if ($("album").classList.contains("activa")) pintar(); }
    });
    filtrar();
    actualizarProgreso();
    iniciarCuenta();
  }
  init();
})();
