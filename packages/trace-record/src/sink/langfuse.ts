import type { TraceSink } from "./types.js";

export interface LangfuseSinkOpts {
  publicKey?: string;
  secretKey?: string;
  baseUrl?: string;
}

/**
 * Langfuse 双写占位（二期）。
 * 开关位在 config.trace.langfuse_dual_write；本阶段只留签名，不发网络请求。
 */
export function createLangfuseSink(_opts: LangfuseSinkOpts = {}): TraceSink {
  // TODO(phase-2): 实现 Langfuse OTEL/ingestion 双写，与 mongoSink 并联；
  // 故障同样吞掉，绝不阻塞主链路。
  return {
    async saveTrace(_trace, _spans) {
      // no-op placeholder
    },
  };
}
