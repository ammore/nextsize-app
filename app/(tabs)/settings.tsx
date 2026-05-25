import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
  Share,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/AuthContext';
import { useChildren } from '../../hooks/useChildren';
import { useSizes } from '../../hooks/useSizes';
import { deleteChild } from '../../services/children';
import { signOut } from '../../services/auth';
import { supabase } from '../../lib/supabase';
import ChildModal from '../../components/ChildModal';
import FeedbackModal from '../../components/FeedbackModal';
import { Colors, Spacing, FontSize, Radius } from '../../constants/theme';
import { Child } from '../../types';

const INVITE_BASE_URL = 'https://nextsize-app.vercel.app';

async function createInvite(householdId: string, userId: string): Promise<string> {
  const token =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);

  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const { error } = await supabase.from('household_invite').insert({
    household_id: householdId,
    invited_by: userId,
    token,
    expires_at: expiresAt,
  });
  if (error) throw error;

  return `${INVITE_BASE_URL}/?invite=${token}`;
}

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { household, user } = useAuth();
  const { children, loading, error: childrenError, refresh } = useChildren(household?.id ?? null);
  const { labelFor: sizeLabel } = useSizes();
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<Child | undefined>();
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [inviteLoading, setInviteLoading] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const openAdd = () => { setEditingChild(undefined); setChildModalOpen(true); };
  const openEdit = (child: Child) => { setEditingChild(child); setChildModalOpen(true); };

  const handleDelete = (child: Child) => {
    const doDelete = async () => { await deleteChild(child.id); refresh(); };
    if (Platform.OS === 'web') {
      if (window.confirm(`Remove ${child.name}?`)) doDelete();
    } else {
      const { Alert } = require('react-native');
      Alert.alert('Remove child', `Remove ${child.name}?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  const handleInvite = async () => {
    if (!household || !user) return;
    setInviteLoading(true);
    setInviteError(null);
    setInviteLink(null);
    setCopied(false);
    try {
      const link = await createInvite(household.id, user.id);
      setInviteLink(link);
    } catch (e: any) {
      setInviteError(e?.message ?? 'Failed to create invite');
    } finally {
      setInviteLoading(false);
    }
  };

  const handleCopyOrShare = async () => {
    if (!inviteLink) return;
    if (Platform.OS === 'web') {
      try {
        await navigator.clipboard.writeText(inviteLink);
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } catch {
        // fallback: do nothing
      }
    } else {
      await Share.share({ message: inviteLink, url: inviteLink });
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { paddingTop: insets.top }]}>Settings</Text>

        {/* ── Children ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Children</Text>
            <TouchableOpacity style={styles.addButton} onPress={openAdd}>
              <Text style={styles.addButtonText}>+ Add child</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator color={Colors.forestGreen} style={{ marginTop: Spacing.md }} />
          ) : childrenError ? (
            <Text style={styles.errorText}>{childrenError}</Text>
          ) : children.length === 0 ? (
            <Text style={styles.empty}>No children yet. Tap + Add child to get started.</Text>
          ) : (
            children.map((child) => (
              <View key={child.id} style={styles.card}>
                <View style={styles.cardMain}>
                  <Text style={styles.childName}>{child.name}</Text>
                  <View style={styles.childMeta}>
                    <Text style={styles.metaText}>
                      Size: <Text style={styles.metaBold}>{sizeLabel(child.current_clothing_size_id)}</Text>
                    </Text>
                    <Text style={styles.metaDot}>·</Text>
                    <Text style={styles.metaText}>
                      Look-ahead: <Text style={styles.metaBold}>{child.look_ahead_count}</Text>
                    </Text>
                  </View>
                </View>
                <View style={styles.cardActions}>
                  <TouchableOpacity onPress={() => openEdit(child)} style={styles.editButton}>
                    <Text style={styles.editButtonText}>Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDelete(child)}>
                    <Text style={styles.deleteText}>Remove</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </View>

        {/* ── Account ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Account</Text>
            <TouchableOpacity
              style={styles.addButton}
              onPress={handleInvite}
              disabled={inviteLoading}
            >
              {inviteLoading ? (
                <ActivityIndicator color={Colors.white} size="small" />
              ) : (
                <Text style={styles.addButtonText}>Invite a member</Text>
              )}
            </TouchableOpacity>
          </View>
          {user?.email && <Text style={styles.email}>{user.email}</Text>}
          {household?.name && (
            <Text style={styles.householdName}>Household: {household.name}</Text>
          )}
          {inviteError && <Text style={styles.errorText}>{inviteError}</Text>}
          {inviteLink && (
            <View style={styles.inviteBox}>
              <Text style={styles.inviteLabel}>Invite link (expires in 7 days)</Text>
              <Text style={styles.inviteLink} numberOfLines={1} ellipsizeMode="middle">
                {inviteLink}
              </Text>
              <TouchableOpacity style={styles.copyButton} onPress={handleCopyOrShare}>
                <Text style={styles.copyButtonText}>
                  {Platform.OS === 'web'
                    ? copied ? 'Copied!' : 'Copy link'
                    : 'Share link'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Feedback ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Feedback</Text>
          <TouchableOpacity style={styles.feedbackButton} onPress={() => setFeedbackOpen(true)}>
            <Text style={styles.feedbackButtonText}>Report a problem</Text>
          </TouchableOpacity>
        </View>

        {/* ── Sign out ── */}
        <TouchableOpacity style={styles.signOut} onPress={signOut}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </ScrollView>

      {household && (
        <ChildModal
          visible={childModalOpen}
          onClose={() => setChildModalOpen(false)}
          onSaved={refresh}
          householdId={household.id}
          child={editingChild}
        />
      )}

      {user && (
        <FeedbackModal
          visible={feedbackOpen}
          onClose={() => setFeedbackOpen(false)}
          userId={user.id}
          householdId={household?.id ?? null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream },
  content: { padding: Spacing.lg, paddingBottom: 60, gap: Spacing.xl },

  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.charcoal },

  section: { gap: Spacing.sm },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sectionTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },

  addButton: {
    backgroundColor: Colors.forestGreen,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  addButtonText: { color: Colors.white, fontWeight: '600', fontSize: FontSize.sm },

  empty: { fontSize: FontSize.sm, color: Colors.muted },

  card: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  cardMain: { flex: 1, gap: 4 },
  childName: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },
  childMeta: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  metaText: { fontSize: FontSize.sm, color: Colors.muted },
  metaBold: { fontWeight: '600', color: Colors.charcoal },
  metaDot: { color: Colors.muted },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  editButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.sm,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  editButtonText: { fontSize: FontSize.sm, color: Colors.charcoal, fontWeight: '600' },
  deleteText: { fontSize: FontSize.sm, color: Colors.danger, fontWeight: '600' },

  errorText: { fontSize: FontSize.sm, color: Colors.danger },
  email: { fontSize: FontSize.sm, color: Colors.muted },
  householdName: { fontSize: FontSize.sm, color: Colors.muted },

  inviteBox: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  inviteLabel: { fontSize: FontSize.xs, color: Colors.muted, fontWeight: '600' },
  inviteLink: { fontSize: FontSize.xs, color: Colors.charcoal, fontFamily: 'monospace' },
  copyButton: {
    backgroundColor: Colors.forestGreen,
    borderRadius: Radius.pill,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    alignSelf: 'flex-start',
  },
  copyButtonText: { color: Colors.white, fontSize: FontSize.sm, fontWeight: '600' },

  feedbackButton: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  feedbackButtonText: { color: Colors.forestGreen, fontWeight: '600', fontSize: FontSize.md },

  signOut: {
    backgroundColor: Colors.danger,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  signOutText: { color: Colors.white, fontWeight: '600', fontSize: FontSize.md },
});
