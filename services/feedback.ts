import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { validateMessage, MAX_MESSAGE_LENGTH } from '../lib/feedbackValidation';

export { validateMessage, MAX_MESSAGE_LENGTH };

interface SubmitArgs {
  message: string;
  userId: string;
  householdId: string | null;
}

export async function submitFeedback({ message, userId, householdId }: SubmitArgs): Promise<void> {
  const validation = validateMessage(message);
  if (!validation.ok) throw new Error(validation.error);

  const appVersion = Constants.expoConfig?.version ?? 'unknown';
  const platform = Platform.OS === 'ios' || Platform.OS === 'android' || Platform.OS === 'web'
    ? Platform.OS
    : null;

  const { error } = await supabase.from('tester_feedback').insert({
    user_id: userId,
    household_id: householdId,
    message: message.trim(),
    platform,
    app_version: appVersion,
  });
  if (error) throw error;
}
