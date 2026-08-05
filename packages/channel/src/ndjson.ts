import type { WireEvent, WireEventHandler } from "@themis/contracts";

/**
 * NDJSON 出口：每个 WireEvent 一行 JSON，立即写（CLI / metis 共用）。
 */
export function createNdjsonWriter(stream: NodeJS.WritableStream): WireEventHandler {
  return (event: WireEvent) => {
    stream.write(`${JSON.stringify(event)}\n`);
  };
}
