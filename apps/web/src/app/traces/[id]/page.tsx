import { TraceDetailClient } from "@/components/traces/trace-detail-client";

export default async function TracePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TraceDetailClient traceId={id} />;
}
