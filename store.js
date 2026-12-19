// Capa de datos: Supabase (base de datos, sesión, láminas) y el chat con Claude.
(() => {
  const C = window.DD_CONFIG || {};
  const $ = (s) => document.querySelector(s);
  const configured = /^https:\/\//.test(C.url || "") && !/PEGAR/.test(C.key || "");
  const sb = configured && window.supabase
    ? window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } })
    : null;
  let uid = null, readyCb = null, started = false, channel = null;
  const cache = {}, subs = {}, imgUrls = {};

  const snap = (name) => ({ docs: Object.entries(cache[name] || {}).map(([id, data]) => ({ id, data: () => data })) });
  const emit = (name) => { const s = subs[name]; if (s) s.cb(snap(name)); };

  async function load(name) {
    const { data, error } = await sb.from("docs").select("id,data").eq("col", name).limit(5000);
    if (error) { const s = subs[name]; if (s && s.err) s.err(error); return; }
    const m = {}; data.forEach((r) => { m[r.id] = r.data; }); cache[name] = m; emit(name);
  }
  const loadAll = () => Object.keys(subs).forEach(load);

  function collection(name) {
    return {
      doc: (id) => ({
        async set(d) {
          (cache[name] = cache[name] || {})[id] = d;
          const { error } = await sb.from("docs").upsert({ user_id: uid, col: name, id, data: d, updated_at: new Date().toISOString() });
          if (error) throw error;
        },
        async delete() {
          if (cache[name]) delete cache[name][id];
          const { error } = await sb.from("docs").delete().match({ user_id: uid, col: name, id });
          if (error) throw error;
        },
      }),
      onSnapshot(cb, err) { subs[name] = { cb, err }; load(name); },
    };
  }

  function listen() {
    if (channel) return;
    channel = sb.channel("docs-" + uid)
      .on("postgres_changes", { event: "*", schema: "public", table: "docs", filter: "user_id=eq." + uid }, (p) => {
        const row = p.eventType === "DELETE" ? p.old : p.new;
        if (!row || !row.col) return;
        const m = (cache[row.col] = cache[row.col] || {});
        if (p.eventType === "DELETE") delete m[row.id]; else m[row.id] = row.data;
        emit(row.col);
      })
      .subscribe();
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && uid) loadAll(); });

  // Láminas guardadas en el almacenamiento privado (bucket "laminas").
  const imgPath = (id) => uid + "/" + id + ".jpg";
  async function signImgs(ids) {
    const need = [...new Set(ids)].filter((x) => /^[a-f0-9]{16,64}$/.test(String(x)) && !imgUrls[x]);
    if (!need.length || !sb) return 0;
    const { data, error } = await sb.storage.from("laminas").createSignedUrls(need.map(imgPath), 60 * 60 * 24 * 7);
    if (error || !data) return 0;
    let n = 0; data.forEach((r, i) => { if (r.signedUrl) { imgUrls[need[i]] = r.signedUrl; n++; } });
    return n;
  }

  // Chat con Claude, a través de la función "claude" de Supabase (la clave nunca llega al navegador).
  async function sample(input, opts = {}) {
    if (!sb) throw { code: "unavailable" };
    const messages = typeof input === "string" ? [{ role: "user", content: input }] : input;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) throw { code: "session_expired" };
    let r;
    try {
      r = await fetch(C.url + "/functions/v1/claude", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + session.access_token, apikey: C.key },
        body: JSON.stringify({ messages, tier: opts.modelTier === "quick" ? "quick" : "default" }),
        signal: opts.signal,
      });
    } catch (e) { throw { code: e && e.name === "AbortError" ? "cancelled" : "network" }; }
    if (!r.ok) throw { code: r.status === 429 ? "rate_limited" : r.status === 401 ? "session_expired" : r.status === 503 ? "no_key" : "error" };
    const rd = r.body.getReader(), dec = new TextDecoder();
    let text = "";
    try {
      for (;;) {
        const { done, value } = await rd.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        if (opts.onText) opts.onText({ text });
      }
    } catch (e) { throw { code: e && e.name === "AbortError" ? "cancelled" : "network", text }; }
    return { text };
  }

  // Mudanza: archivo .json con {posts, ideas, cats, rules, images:{id: base64}}.
  async function importFile(file, log) {
    const j = JSON.parse(await file.text());
    const rows = [];
    ["posts", "ideas", "cats", "rules"].forEach((col) => (j[col] || []).forEach((d) => {
      if (d && d.id) rows.push({ user_id: uid, col, id: String(d.id), data: d, updated_at: new Date().toISOString() });
    }));
    for (let i = 0; i < rows.length; i += 200) {
      const { error } = await sb.from("docs").upsert(rows.slice(i, i + 200));
      if (error) throw error;
      log("Datos: " + Math.min(i + 200, rows.length) + " de " + rows.length);
    }
    const imgs = Object.entries(j.images || {});
    for (let i = 0; i < imgs.length; i++) {
      const [id, b64] = imgs[i];
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const { error } = await sb.storage.from("laminas").upload(imgPath(id), new Blob([bin], { type: "image/jpeg" }), { upsert: true, contentType: "image/jpeg" });
      if (error) throw error;
      log("Datos: " + rows.length + " listos\nLáminas: " + (i + 1) + " de " + imgs.length);
    }
    loadAll();
    return { rows: rows.length, imgs: imgs.length };
  }

  // Pantalla de entrada
  function gate(show, msg) {
    $("#gate").hidden = !show;
    if (msg !== undefined) $("#g-err").textContent = msg;
  }
  const errMsg = (e) => {
    const m = (e && e.message) || "";
    if (/Invalid login/i.test(m)) return "Correo o contraseña incorrectos.";
    if (/Email not confirmed/i.test(m)) return "Primero confirma tu correo con el link que te llegó.";
    if (/already registered/i.test(m)) return "Ese correo ya tiene cuenta: toca Entrar.";
    if (/Signups not allowed/i.test(m)) return "Ya no se pueden crear cuentas nuevas.";
    return "No se pudo: " + (m || "intenta de nuevo.");
  };
  function start(session) {
    uid = session.user.id;
    $("#a-mail").textContent = session.user.email || "";
    gate(false, "");
    if (!started && readyCb) { started = true; readyCb({ collection }); }
    listen();
  }

  function boot() {
    if (!sb) { gate(true, "Falta configurar la conexión (config.js)."); return; }
    $("#gform").addEventListener("submit", async (e) => {
      e.preventDefault();
      gate(true, "Entrando…");
      const { data, error } = await sb.auth.signInWithPassword({ email: $("#g-mail").value.trim(), password: $("#g-pass").value });
      if (error) gate(true, errMsg(error)); else start(data.session);
    });
    $("#g-up").addEventListener("click", async () => {
      const f = $("#gform"); if (!f.reportValidity()) return;
      gate(true, "Creando cuenta…");
      const { data, error } = await sb.auth.signUp({ email: $("#g-mail").value.trim(), password: $("#g-pass").value, options: { emailRedirectTo: location.href.split("#")[0] } });
      if (error) gate(true, errMsg(error));
      else if (data.session) start(data.session);
      else gate(true, "Listo. Revisa tu correo, confirma la cuenta y luego toca Entrar.");
    });
    sb.auth.onAuthStateChange((ev, session) => {
      if (ev === "SIGNED_OUT") { location.reload(); return; }
      if (session && !uid) start(session);
    });
    sb.auth.getSession().then(({ data }) => { if (data.session) start(data.session); else gate(true); });

    // Cuenta, mudanza e instalación
    const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
    $("#a-ios").hidden = standalone || !/iPhone|iPad|iPod/.test(navigator.userAgent);
    $("#acct").addEventListener("click", () => $("#adlg").showModal());
    $("#a-close").addEventListener("click", () => $("#adlg").close());
    $("#a-out").addEventListener("click", () => sb.auth.signOut());
    $("#a-file").addEventListener("change", async (e) => {
      const f = e.target.files[0]; if (!f) return;
      const p = $("#a-prog"); p.textContent = "Importando…";
      try { const r = await importFile(f, (t) => { p.textContent = t; }); p.textContent = "Listo: " + r.rows + " elementos y " + r.imgs + " láminas importados."; }
      catch (x) { p.textContent = "No se pudo importar: " + ((x && x.message) || "archivo no válido"); }
      e.target.value = "";
    });
    let deferred = null;
    addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; $("#inst").hidden = false; });
    $("#inst").addEventListener("click", async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; $("#inst").hidden = true; });
    addEventListener("appinstalled", () => { $("#inst").hidden = true; });
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  window.DD = {
    onReady(cb) { readyCb = cb; if (uid && !started) { started = true; cb({ collection }); } },
    sample: sb ? sample : null,
    imgUrl: (id) => imgUrls[id] || "",
    signImgs,
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
})();
