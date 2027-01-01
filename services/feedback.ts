import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { apiFetch } from '../lib/api';
import { validateMessage, MAX_MESSAGE_LENGTH } from '../lib/feedbackValidation';

export { validateMessage, MAX_MESSAGE_LENGTH };

interface SubmitArgs {
  message: string;
  userId?: string;
  householdId?: string | null;
}

export async function submitFeedback({ message }: SubmitArgs): Promise<void> {
  const validation = validateMessage(message);
  if (!validation.ok) throw new Error(validation.error);

  const appVersion = Constants.expoConfig?.version ?? 'unknown';
  const platform =
    Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web'
      ? Platform.OS
      : null;

  await apiFetch('/api/feedback', {
    method: 'POST',
    body: JSON.stringify({
      message: message.trim(),
      platform,
      appVersion,
    }),
  });
}
