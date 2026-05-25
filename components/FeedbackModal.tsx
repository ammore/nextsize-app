import { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { submitFeedback, MAX_MESSAGE_LENGTH } from '../services/feedback';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  userId: string;
  householdId: string | null;
}

export default function FeedbackModal({ visible, onClose, userId, householdId }: Props) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setMessage('');
    setError(null);
    setSent(false);
    setSending(false);
  }, [visible]);

  const handleSend = async () => {
    setSending(true);
    setError(null);
    try {
      await submitFeedback({ message, userId, householdId });
      setSent(true);
    } catch (e: any) {
      setError(e?.message ?? 'Failed to send feedback');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.cancel}>{sent ? 'Close' : 'Cancel'}</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Report a problem</Text>
        {sent ? (
          <View style={{ width: 40 }} />
        ) : (
          <TouchableOpacity onPress={handleSend} disabled={sending}>
            {sending
              ? <ActivityIndicator color={Colors.forestGreen} />
              : <Text style={styles.send}>Send</Text>}
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {sent ? (
          <View style={styles.sentBox}>
            <Text style={styles.sentTitle}>Thanks for the report</Text>
            <Text style={styles.sentBody}>
              We received your feedback and will take a look. Tap Close to return to Settings.
            </Text>
          </View>
        ) : (
          <>
            <Text style={styles.label}>What happened?</Text>
            <Text style={styles.hint}>
              Describe the bug or feedback. Include what you were doing when it happened.
            </Text>
            <TextInput
              style={styles.input}
              value={message}
              onChangeText={setMessage}
              placeholder="e.g. Voice logging crashed after I said 3 items..."
              placeholderTextColor={Colors.muted}
              multiline
              numberOfLines={8}
              maxLength={MAX_MESSAGE_LENGTH}
              textAlignVertical="top"
              autoFocus
            />
            <Text style={styles.counter}>
              {message.trim().length} / {MAX_MESSAGE_LENGTH}
            </Text>
            {error && <Text style={styles.errorText}>{error}</Text>}
          </>
        )}
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingTop: Platform.OS === 'ios' ? Spacing.lg : Spacing.md,
    paddingBottom: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    backgroundColor: Colors.white,
  },
  title: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },
  cancel: { fontSize: FontSize.md, color: Colors.muted },
  send: { fontSize: FontSize.md, color: Colors.forestGreen, fontWeight: '700' },
  body: { flex: 1, backgroundColor: Colors.cream },
  bodyContent: { padding: Spacing.lg, gap: Spacing.xs, paddingBottom: 60 },
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal, marginTop: Spacing.md },
  hint: { fontSize: FontSize.xs, color: Colors.muted, marginTop: 2, marginBottom: Spacing.xs },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.md,
    color: Colors.charcoal,
    minHeight: 180,
  },
  counter: {
    fontSize: FontSize.xs,
    color: Colors.muted,
    alignSelf: 'flex-end',
    marginTop: Spacing.xs,
  },
  errorText: { fontSize: FontSize.sm, color: Colors.danger, marginTop: Spacing.sm },
  sentBox: { gap: Spacing.md, marginTop: Spacing.lg },
  sentTitle: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.charcoal },
  sentBody: { fontSize: FontSize.md, color: Colors.muted, lineHeight: 22 },
});
