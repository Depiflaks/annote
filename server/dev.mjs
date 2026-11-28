import { build, createServer } from "vite";

const WIDGET_CONFIG = "vite.widget.config.ts";
const CONFIG_LOADER = "runner";

export async function attachDevelopmentMiddleware(app, httpServer) {
  const vite = await createServer({
    configLoader: CONFIG_LOADER,
    server: {
      fs: { allow: ["index.html", "src", "public", "node_modules"] },
      middlewareMode: true,
      hmr: { server: httpServer },
    },
  });
  await build({
    configFile: WIDGET_CONFIG,
    configLoader: CONFIG_LOADER,
    publicDir: false,
    build: { watch: {} },
  });
  app.use(vite.middlewares);
}
