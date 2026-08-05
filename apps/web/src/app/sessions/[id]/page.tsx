import { SessionDetailClient } from "@/components/sessions/session-detail-client";

export default async function SessionDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <SessionDetailClient conversationId={id} />;
}
