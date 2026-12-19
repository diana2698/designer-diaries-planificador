# Designer Diaries: planificador de contenido

App instalable (PWA) para planear el contenido de Designer Diaries: ideas por formato,
calendario, tablero de producción, guiones con Claude y resultados.

- **Código:** este repositorio (se publica con GitHub Pages).
- **Datos:** Supabase (tabla `docs` y bucket privado `laminas`), cada usuario ve solo lo suyo.
- **Claude:** la función `supabase/functions/claude` usa el secreto `ANTHROPIC_API_KEY`;
  la clave nunca llega al navegador ni al repositorio.

## Puesta en marcha

1. Supabase → **SQL Editor** → pegar y ejecutar `supabase/schema.sql`.
2. Supabase → **Edge Functions** → crear la función `claude` con el contenido de
   `supabase/functions/claude/index.ts`.
3. Supabase → **Edge Functions → Secrets** → añadir `ANTHROPIC_API_KEY`.
4. Poner la *Project URL* y la *anon public key* en `config.js` (son públicas).
5. Supabase → **Authentication → URL Configuration** → *Site URL* = la dirección de GitHub Pages.
6. GitHub → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)`.
7. Abrir la app, crear la cuenta y, en **Cuenta → Importar datos**, elegir el archivo de mudanza.
8. Supabase → **Authentication → Sign In / Providers** → desactivar *Allow new users to sign up*.

## Archivos

| Archivo | Qué es |
|---|---|
| `index.html` | Pantallas y estilos |
| `app.js` | Lógica del planificador |
| `store.js` | Conexión con Supabase, sesión, mudanza y chat con Claude |
| `config.js` | Dirección y clave pública de Supabase |
| `sw.js`, `manifest.webmanifest`, `icons/` | Lo que la hace instalable y rápida sin conexión |
