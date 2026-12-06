declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    FAMILY_PIN: string;
    FRONTEND_ORIGIN?: string;
  }
}
