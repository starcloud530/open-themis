import { Hono } from "hono";
import { createChannelApp, createWebAuthMiddleware, type ChannelAppOpts } from "@themis/channel";
import type { ThemisDeps } from "@themis/contracts";
import type { RagStorage } from "@themis/rag";
import { registerEvalRoutes, type EvalAdminOpts } from "./eval-routes.js";

export interface ServerAppOpts extends ChannelAppOpts {
  ragStorage?: RagStorage;
  eval?: EvalAdminOpts;
}

function escapeCypher(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function createApp(deps: ThemisDeps, opts: ServerAppOpts = {}) {
  const admin = opts.admin
    ? {
        ...opts.admin,
        listDocChunks: opts.ragStorage
          ? async ({ groupId, docId }: { groupId: string; docId: string }) => {
              const conn = await opts.ragStorage!.getGraphConn(groupId);
              const res = await conn.query(
                `MATCH (d:Doc {id: '${escapeCypher(docId)}', group_id: '${escapeCypher(groupId)}'})-[:HAS_CHUNK]->(c:Chunk) RETURN c.id AS id, c.content AS content ORDER BY c.id;`,
              );
              const rows = Array.isArray(res) ? res[0] : res;
              const all = rows ? await rows.getAll() : [];
              return all.map((row: Record<string, unknown>) => ({
                id: String(row.id),
                content: String(row.content),
              }));
            }
          : opts.admin.listDocChunks,
      }
    : undefined;

  const app = createChannelApp(deps, { ...opts, admin });

  if (opts.eval) {
    const evalApp = new Hono();
    const webAuth = createWebAuthMiddleware(opts.webToken);
    registerEvalRoutes(evalApp, opts.eval, deps, webAuth);
    app.route("/", evalApp);
  }

  return app;
}
