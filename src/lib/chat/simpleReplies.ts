export function getSimpleConversationReply(question: string): string | null {
  const normalized = question
    .toLowerCase()
    .trim()
    .replace(/[.!?,]+$/g, "")
    .replace(/\s+/g, " ");

  if (/^(hi|hello|hey|hi there|hello there|hey there)$/.test(normalized)) {
    return "Hi! I can help you check the status and updates for your lost and found reports.";
  }
  if (
    /^(thanks|thank you|thanks a lot|thank you so much|thanks so much)$/.test(
      normalized
    )
  ) {
    return "You're welcome! Let me know if you'd like to check another report.";
  }
  if (/^(bye|goodbye|see you|see you later)$/.test(normalized)) {
    return "Goodbye! I'll be here if you need help with your reports.";
  }
  return null;
}
