import type { ZodType } from "zod";
import { zodToJsonSchema } from "./zod-schema.js";
import type { MetisTool, ToolContext } from "./types.js";

export function tool<T>(def: {
  name: string;
  description: string;
  schema: ZodType<T>;
  returnDirectly?: boolean;
  shouldReturn?: (result: unknown) => boolean;
  requiresApproval?: boolean;
  execute: (args: T, ctx: ToolContext) => Promise<unknown>;
}): MetisTool {
  return {
    ...def,
    schema: def.schema as ZodType,
    execute: (args, ctx) => def.execute(def.schema.parse(args), ctx),
  };
}

export function toolJsonSchema(schema: ZodType): Record<string, unknown> {
  return zodToJsonSchema(schema);
}
