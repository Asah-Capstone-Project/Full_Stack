import axiosClient from './axiosClient';

export const ASSISTANT_TIMEOUT_MS = 100000;
export const ASSISTANT_MAX_MESSAGE_LENGTH = 1000;
export const VALID_ASSISTANT_INTENTS = [
  'prediction',
  'sales',
  'system_guide',
  'other',
];

/**
 * POST /api/v1/assistant/chat
 * Mengirim pesan ke Asisten AI (stateless).
 * Payload hanya menerima { message } dan opsional { intent }.
 * Properti context tidak pernah dikirim dari klien sesuai Kontrak API v1.4.
 */
export async function sendAssistantMessage({ message, intent } = {}) {
  const trimmedMessage = typeof message === 'string' ? message.trim() : '';

  const payload = {
    message: trimmedMessage,
  };

  if (
    typeof intent === 'string' &&
    VALID_ASSISTANT_INTENTS.includes(intent.trim())
  ) {
    payload.intent = intent.trim();
  }

  const response = await axiosClient.post('/assistant/chat', payload, {
    timeout: ASSISTANT_TIMEOUT_MS,
  });

  return response.data.data;
}
