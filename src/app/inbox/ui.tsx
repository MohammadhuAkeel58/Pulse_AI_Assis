export const STATE_BADGE: Record<string, { text: string; className: string }> = {
  AI_ACTIVE: { text: "AI answering", className: "bg-emerald-100 text-emerald-800" },
  HUMAN_PENDING: { text: "Needs a person", className: "bg-amber-100 text-amber-800" },
  HUMAN_ACTIVE: { text: "Staff answering", className: "bg-sky-100 text-sky-800" },
};

export const CHANNEL_LABEL: Record<string, string> = {
  WHATSAPP: "WhatsApp",
  MESSENGER: "Messenger",
  INSTAGRAM: "Instagram",
  TEST: "Test chat",
};

export function timeAgo(d: Date, now = new Date()) {
  const s = Math.round((now.getTime() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return d.toLocaleDateString();
}
