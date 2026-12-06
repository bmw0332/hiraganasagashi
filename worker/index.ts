import handler from "vinext/server/fetch-handler";
import api from "./api/worker.mjs";

export default {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext) {
    const { pathname, origin } = new URL(request.url);
    if (pathname.startsWith("/api/")) return api.fetch(request, env);
    if (pathname === "/" && (request.method === "GET" || request.method === "HEAD")) {
      return Response.redirect(new URL("/game/", origin), 302);
    }
    return handler.fetch(request, env, ctx);
  },
};
