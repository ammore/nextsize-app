import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { useAuth } from '../../lib/AuthContext';
import { useChildren } from '../../hooks/useChildren';
import { useSizes } from '../../hooks/useSizes';
import { deleteChild } from '../../services/children';
import { signOut } from '../../services/auth';
import ChildModal from '../../components/ChildModal';
import { Colors, Spacing, FontSize, Radius } from '../../constants/theme';
import { Child } from '../../types';

export default function SettingsScreen() {
  const { household, user } = useAuth();
  const { children, loading, error: childrenError, refresh } = useChildren(household?.id ?? null);
  const { labelFor: sizeLabel } = useSizes();
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [editingChild, setEditingChild] = useState<Child | undefined>();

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

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Settings</Text>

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
          <Text style={styles.sectionTitle}>Account</Text>
          {user?.email && <Text style={styles.email}>{user.email}</Text>}
          {household?.name && (
            <Text style={styles.householdName}>Household: {household.name}</Text>
          )}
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
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream },
  content: { padding: Spacing.lg, paddingTop: 60, paddingBottom: 60, gap: Spacing.xl },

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

  signOut: {
    backgroundColor: Colors.danger,
    paddingVertical: Spacing.md,
    borderRadius: Radius.md,
    alignItems: 'center',
  },
  signOutText: { color: Colors.white, fontWeight: '600', fontSize: FontSize.md },
});
