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
import { supabase } from '../lib/supabase';
import { addChild, updateChild } from '../services/children';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';
import { Child } from '../types';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  householdId: string;
  child?: Child; // if provided, editing; otherwise adding
}

const LOOK_AHEAD_OPTIONS = [1, 2, 3, 4, 5];

export default function ChildModal({ visible, onClose, onSaved, householdId, child }: Props) {
  const [name, setName] = useState('');
  const [birthMonth, setBirthMonth] = useState('');
  const [clothingSizeId, setClothingSizeId] = useState('');
  const [lookAhead, setLookAhead] = useState(3);
  const [sizes, setSizes] = useState<{ id: string; label: string }[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isEditing = !!child;

  useEffect(() => {
    if (!visible) return;
    // Pre-fill when editing
    setName(child?.name ?? '');
    // Convert stored YYYY-MM-01 → MM/YYYY for display
    const stored = child?.birth_date ?? '';
    setBirthMonth(stored ? `${stored.slice(5, 7)}/${stored.slice(0, 4)}` : '');
    setClothingSizeId(child?.current_clothing_size_id ?? '');
    setLookAhead(child?.look_ahead_count ?? 3);
    setError(null);

    supabase
      .from('size')
      .select('id, label, sort_order')
      .in('unit', ['months', 'T', 'kids'])
      .order('sort_order')
      .then(({ data }) => { if (data) setSizes(data); });
  }, [visible]);

  const handleSave = async () => {
    if (!name.trim()) { setError('Name is required.'); return; }
    if (!clothingSizeId) { setError('Please select a clothing size.'); return; }

    setSaving(true);
    setError(null);
    try {
      // Convert MM/YYYY → YYYY-MM-01 for storage
      const match = birthMonth.trim().match(/^(\d{1,2})\/(\d{4})$/);
      const birth_date = match ? `${match[2]}-${match[1].padStart(2, '0')}-01` : null;

      const payload = {
        household_id: householdId,
        name: name.trim(),
        birth_date,
        current_clothing_size_id: clothingSizeId,
        current_shoe_size_id: child?.current_shoe_size_id ?? null,
        look_ahead_count: lookAhead,
      };

      if (isEditing) {
        await updateChild(child!.id, payload);
      } else {
        await addChild(payload as Omit<Child, 'id'>);
      }
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e.message ?? 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.cancel}>Cancel</Text>
        </TouchableOpacity>
        <Text style={styles.title}>{isEditing ? 'Edit Child' : 'Add Child'}</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          {saving
            ? <ActivityIndicator color={Colors.forestGreen} />
            : <Text style={styles.save}>Save</Text>}
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {error && <Text style={styles.errorText}>{error}</Text>}

        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          placeholder="e.g. Maya"
          placeholderTextColor={Colors.muted}
          autoFocus={!isEditing}
        />

        <Text style={styles.label}>
          Birth month <Text style={styles.labelOptional}>(optional — used to estimate age, format MM/YYYY)</Text>
        </Text>
        <TextInput
          style={styles.input}
          value={birthMonth}
          onChangeText={setBirthMonth}
          placeholder="e.g. 06/2021"
          placeholderTextColor={Colors.muted}
          keyboardType="numeric"
        />

        <Text style={styles.label}>Current clothing size</Text>
        <View style={styles.pills}>
          {sizes.map((s) => (
            <TouchableOpacity
              key={s.id}
              style={[styles.pill, clothingSizeId === s.id && styles.pillActive]}
              onPress={() => setClothingSizeId(s.id)}
            >
              <Text style={[styles.pillText, clothingSizeId === s.id && styles.pillTextActive]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>
          Look-ahead <Text style={styles.labelOptional}>(how many sizes ahead to track gaps)</Text>
        </Text>
        <View style={styles.pills}>
          {LOOK_AHEAD_OPTIONS.map((n) => (
            <TouchableOpacity
              key={n}
              style={[styles.pill, lookAhead === n && styles.pillActive]}
              onPress={() => setLookAhead(n)}
            >
              <Text style={[styles.pillText, lookAhead === n && styles.pillTextActive]}>{n}</Text>
            </TouchableOpacity>
          ))}
        </View>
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
  save: { fontSize: FontSize.md, color: Colors.forestGreen, fontWeight: '700' },
  body: { flex: 1, backgroundColor: Colors.cream },
  bodyContent: { padding: Spacing.lg, gap: Spacing.xs, paddingBottom: 60 },
  errorText: { fontSize: FontSize.sm, color: Colors.danger, marginBottom: Spacing.sm },
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal, marginTop: Spacing.md },
  labelOptional: { fontSize: FontSize.xs, fontWeight: '400', color: Colors.muted },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.md,
    color: Colors.charcoal,
    marginTop: Spacing.xs,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, marginTop: Spacing.xs },
  pill: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  pillActive: { backgroundColor: Colors.forestGreen, borderColor: Colors.forestGreen },
  pillText: { fontSize: FontSize.sm, color: Colors.charcoal },
  pillTextActive: { color: Colors.white, fontWeight: '600' },
});
