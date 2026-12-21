// Cuenta + sincronización con Supabase (opcional)
window.Sync = (() => {
  const cfg = window.ALBUM_CONFIG || {};
  const enabled = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase);
  let sb = null, user = null, listeners = [];
  if (enabled) sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);

  const msg = e => {
    const m = (e && e.message || "").toLowerCase();
    if (m.includes("invalid login")) return "Email o contraseña incorrectos.";
    if (m.includes("already registered")) return "Ese email ya tiene cuenta: tocá «Ingresar».";
    if (m.includes("password")) return "La contraseña debe tener al menos 6 caracteres.";
    if (m.includes("confirm")) return "Revisá tu email para confirmar la cuenta y después ingresá.";
    if (m.includes("fetch") || m.includes("network")) return "No hay conexión. Probá de nuevo.";
    return e && e.message ? e.message : "Ocurrió un error.";
  };

  async function init() {
    if (!enabled) return null;
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    sb.auth.onAuthStateChange((_ev, s) => {
      const nuevo = s ? s.user : null;
      if ((nuevo && nuevo.id) !== (user && user.id)) { user = nuevo; listeners.forEach(f => f(user)); }
    });
    return user;
  }
  async function entrar(email, pass) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
    if (error) throw new Error(msg(error));
    user = data.user; return user;
  }
  async function crear(email, pass) {
    const { data, error } = await sb.auth.signUp({ email, password: pass });
    if (error) throw new Error(msg(error));
    if (!data.session) throw new Error("Revisá tu email para confirmar la cuenta y después ingresá.");
    user = data.user; return user;
  }
  async function salir() { await sb.auth.signOut(); user = null; }
  async function pull() {
    const { data, error } = await sb.from("progreso").select("tengo").eq("user_id", user.id).maybeSingle();
    if (error) throw new Error(msg(error));
    return data ? data.tengo : null;
  }
  async function push(arr) {
    const { error } = await sb.from("progreso").upsert({ user_id: user.id, tengo: arr, updated_at: new Date().toISOString() });
    if (error) throw new Error(msg(error));
  }
  return {
    enabled, init, entrar, crear, salir, pull, push,
    get user() { return user; },
    onChange(f) { listeners.push(f); }
  };
})();
