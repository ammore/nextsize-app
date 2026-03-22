import { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../lib/AuthContext';
import { createHousehold } from '../services/auth';
import { addChild as addChildService } from '../services/children';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';
import SizeChartModal from '../components/SizeChartModal';

const CLOTHING_SIZE_GROUPS = [
  {
    group: 'Baby',
    sizes: [
      { id: '20000000-0000-0000-0000-000000000100', label: 'Preemie' },
      { id: '20000000-0000-0000-0000-000000000101', label: 'Newborn' },
      { id: '20000000-0000-0000-0000-000000000001', label: '0-3m' },
      { id: '20000000-0000-0000-0000-000000000002', label: '3-6m' },
      { id: '20000000-0000-0000-0000-000000000102', label: '6-9m' },
      { id: '20000000-0000-0000-0000-000000000003', label: '6-12m' },
      { id: '20000000-0000-0000-0000-000000000004', label: '12-18m' },
      { id: '20000000-0000-0000-0000-000000000005', label: '18-24m' },
    ],
  },
  {
    group: 'Toddler',
    sizes: [
      { id: '20000000-0000-0000-0000-000000000006', label: '2T' },
      { id: '20000000-0000-0000-0000-000000000007', label: '3T' },
      { id: '20000000-0000-0000-0000-000000000008', label: '4T' },
      { id: '20000000-0000-0000-0000-000000000009', label: '5T' },
    ],
  },
  {
    group: 'Little Kid',
    sizes: [
      { id: '20000000-0000-0000-0000-000000000010', label: '6' },
      { id: '20000000-0000-0000-0000-000000000011', label: '7' },
      { id: '20000000-0000-0000-0000-000000000012', label: '8' },
    ],
  },
  {
    group: 'Big Kid',
    sizes: [
      { id: '20000000-0000-0000-0000-000000000013', label: '10' },
      { id: '20000000-0000-0000-0000-000000000014', label: '12' },
      { id: '20000000-0000-0000-0000-000000000103', label: '14' },
      { id: '20000000-0000-0000-0000-000000000104', label: '16' },
      { id: '20000000-0000-0000-0000-000000000105', label: '18' },
    ],
  },
];

const SHOE_SIZE_GROUPS = [
  {
    group: 'Infant',
    sizes: [
      { id: '30000000-0000-0000-0000-000000000001', label: '1' },
      { id: '30000000-0000-0000-0000-000000000002', label: '2' },
      { id: '30000000-0000-0000-0000-000000000003', label: '3' },
      { id: '30000000-0000-0000-0000-000000000004', label: '4' },
    ],
  },
  {
    group: 'Toddler',
    sizes: [
      { id: '30000000-0000-0000-0000-000000000005', label: '5' },
      { id: '30000000-0000-0000-0000-000000000006', label: '6' },
      { id: '30000000-0000-0000-0000-000000000007', label: '7' },
      { id: '30000000-0000-0000-0000-000000000008', label: '8' },
    ],
  },
  {
    group: 'Little Kid',
    sizes: [
      { id: '30000000-0000-0000-0000-000000000009', label: '9' },
      { id: '30000000-0000-0000-0000-000000000010', label: '10' },
      { id: '30000000-0000-0000-0000-000000000011', label: '11' },
      { id: '30000000-0000-0000-0000-000000000012', label: '12' },
      { id: '30000000-0000-0000-0000-000000000013', label: '12.5' },
      { id: '30000000-0000-0000-0000-000000000014', label: '13' },
      { id: '30000000-0000-0000-0000-000000000015', label: '13.5' },
    ],
  },
  {
    group: 'Big Kid',
    sizes: [
      { id: '30000000-0000-0000-0000-000000000016', label: '1Y' },
      { id: '30000000-0000-0000-0000-000000000017', label: '2Y' },
      { id: '30000000-0000-0000-0000-000000000018', label: '3Y' },
      { id: '30000000-0000-0000-0000-000000000019', label: '4Y' },
    ],
  },
];

interface ChildEntry {
  name: string;
  birthMonth: string;
  birthYear: string;
  clothingSizeId: string;
  shoeSizeId: string;
  lookAhead: number;
}

const emptyChild = (): ChildEntry => ({
  name: '', birthMonth: '', birthYear: '',
  clothingSizeId: '', shoeSizeId: '', lookAhead: 3,
});

export default function OnboardingScreen() {
  const { user, refreshHousehold } = useAuth();
  const [householdName, setHouseholdName] = useState('');
  const [children, setChildren] = useState<ChildEntry[]>([emptyChild()]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sizeChartTab, setSizeChartTab] = useState<'clothing' | 'shoes'>('shoes');
  const [sizeChartOpen, setSizeChartOpen] = useState(false);

  const updateChild = (index: number, patch: Partial<ChildEntry>) => {
    setChildren((prev) => prev.map((c, i) => i === index ? { ...c, ...patch } : c));
  };

  const addChild = () => setChildren((prev) => [...prev, emptyChild()]);

  const removeChild = (index: number) => {
    if (children.length === 1) return;
    setChildren((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFinish = async () => {
    setError(null);
    if (!householdName.trim()) {
      setError('Please enter a household name');
      return;
    }
    for (const child of children) {
      if (!child.name.trim() || !child.clothingSizeId || !child.shoeSizeId) {
        setError('Please fill in a name and select clothing and shoe sizes for each child');
        return;
      }
    }
    if (!user) return;

    setLoading(true);
    try {
      const household = await createHousehold(householdName.trim(), user.id);
      for (const child of children) {
        await addChildService({
          household_id: household.id,
          name: child.name.trim(),
          birth_date: child.birthYear && child.birthMonth
            ? `${child.birthYear}-${child.birthMonth.padStart(2, '0')}-01`
            : new Date().toISOString().slice(0, 10),
          current_clothing_size_id: child.clothingSizeId,
          current_shoe_size_id: child.shoeSizeId,
          look_ahead_count: child.lookAhead,
        });
      }
      await refreshHousehold();
      router.replace('/(tabs)/staples');
    } catch (e: any) {
      setError(e.message ?? 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Welcome to Next Size</Text>
      <Text style={styles.subtitle}>Let's set up your household</Text>

      {/* Household */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Household</Text>
        <Text style={styles.label}>Name</Text>
        <TextInput
          style={styles.input}
          value={householdName}
          onChangeText={setHouseholdName}
          placeholder="e.g. The Morelands"
          placeholderTextColor={Colors.muted}
        />
      </View>

      {/* Children */}
      {children.map((child, index) => (
        <View key={index} style={styles.card}>
          <View style={styles.cardTitleRow}>
            <Text style={styles.cardTitle}>
              {children.length === 1 ? 'Child' : `Child ${index + 1}`}
            </Text>
            {children.length > 1 && (
              <TouchableOpacity onPress={() => removeChild(index)}>
                <Text style={styles.removeText}>Remove</Text>
              </TouchableOpacity>
            )}
          </View>

          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            value={child.name}
            onChangeText={(v) => updateChild(index, { name: v })}
            placeholder="Child's name"
            placeholderTextColor={Colors.muted}
          />

          <Text style={styles.label}>Birth month & year</Text>
          <View style={styles.row}>
            <TextInput
              style={[styles.input, styles.inputSmall]}
              value={child.birthMonth}
              onChangeText={(v) => updateChild(index, { birthMonth: v })}
              placeholder="MM"
              placeholderTextColor={Colors.muted}
              keyboardType="number-pad"
              maxLength={2}
            />
            <TextInput
              style={[styles.input, styles.inputMedium]}
              value={child.birthYear}
              onChangeText={(v) => updateChild(index, { birthYear: v })}
              placeholder="YYYY"
              placeholderTextColor={Colors.muted}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>

          {/* Clothing size */}
          <View style={styles.sizeSection}>
            <View style={styles.labelRow}>
              <Text style={styles.sizeSectionTitle}>Clothing size (US)</Text>
              <TouchableOpacity onPress={() => { setSizeChartTab('clothing'); setSizeChartOpen(true); }}>
                <Text style={styles.chartLink}>Size chart</Text>
              </TouchableOpacity>
            </View>
            {CLOTHING_SIZE_GROUPS.map((group) => (
              <View key={group.group} style={styles.sizeGroup}>
                <Text style={styles.sizeGroupLabel}>{group.group}</Text>
                <View style={styles.pills}>
                  {group.sizes.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.pill, child.clothingSizeId === s.id && styles.pillActive]}
                      onPress={() => updateChild(index, { clothingSizeId: s.id })}
                    >
                      <Text style={[styles.pillText, child.clothingSizeId === s.id && styles.pillTextActive]}>
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
          </View>

          {/* Shoe size */}
          <View style={styles.sizeSection}>
            <View style={styles.labelRow}>
              <Text style={styles.sizeSectionTitle}>Shoe size (US)</Text>
              <TouchableOpacity onPress={() => { setSizeChartTab('shoes'); setSizeChartOpen(true); }}>
                <Text style={styles.chartLink}>Size chart</Text>
              </TouchableOpacity>
            </View>
            {SHOE_SIZE_GROUPS.map((group) => (
              <View key={group.group} style={styles.sizeGroup}>
                <Text style={styles.sizeGroupLabel}>{group.group}</Text>
                <View style={styles.pills}>
                  {group.sizes.map((s) => (
                    <TouchableOpacity
                      key={s.id}
                      style={[styles.pill, child.shoeSizeId === s.id && styles.pillActive]}
                      onPress={() => updateChild(index, { shoeSizeId: s.id })}
                    >
                      <Text style={[styles.pillText, child.shoeSizeId === s.id && styles.pillTextActive]}>
                        {s.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            ))}
          </View>

          {/* Look ahead */}
          <View style={styles.sizeSection}>
            <Text style={styles.sizeSectionTitle}>Sizes to plan ahead ({child.lookAhead})</Text>
            <Text style={styles.lookAheadHint}>How many sizes beyond current to track gaps for</Text>
            <View style={styles.row}>
              {[1, 2, 3, 4, 5].map((n) => (
                <TouchableOpacity
                  key={n}
                  style={[styles.pill, child.lookAhead === n && styles.pillActive]}
                  onPress={() => updateChild(index, { lookAhead: n })}
                >
                  <Text style={[styles.pillText, child.lookAhead === n && styles.pillTextActive]}>{n}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      ))}

      {/* Add another child */}
      <TouchableOpacity style={styles.addChildButton} onPress={addChild}>
        <Text style={styles.addChildText}>+ Add another child</Text>
      </TouchableOpacity>

      <SizeChartModal
        visible={sizeChartOpen}
        onClose={() => setSizeChartOpen(false)}
        initialTab={sizeChartTab}
      />

      {error && <Text style={styles.errorText}>{error}</Text>}

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={handleFinish}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={Colors.white} />
        ) : (
          <Text style={styles.buttonText}>Get started</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream },
  content: { padding: Spacing.xl, paddingTop: 80, paddingBottom: 60 },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.forestGreen },
  subtitle: { fontSize: FontSize.md, color: Colors.muted, marginTop: Spacing.xs, marginBottom: Spacing.xl },
  section: { marginBottom: Spacing.xl },
  sectionTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.charcoal, marginBottom: Spacing.md },
  labelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: Spacing.md, marginBottom: Spacing.xs },
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal },
  chartLink: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.forestGreen },
  input: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
    fontSize: FontSize.md,
    color: Colors.charcoal,
  },
  inputSmall: { width: 70 },
  inputMedium: { flex: 1, marginLeft: Spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  sizeGroup: { marginTop: Spacing.sm },
  sizeGroupLabel: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.muted, textTransform: 'uppercase', letterSpacing: 0.6, marginBottom: Spacing.xs },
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
  button: {
    backgroundColor: Colors.forestGreen,
    borderRadius: Radius.md,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: Spacing.md,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: Colors.white, fontSize: FontSize.md, fontWeight: '600' },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.charcoal },
  cardTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm },
  removeText: { fontSize: FontSize.sm, color: Colors.amber, fontWeight: '600' },
  sizeSection: {
    marginTop: Spacing.lg,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  sizeSectionTitle: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.charcoal, marginBottom: Spacing.xs },
  lookAheadHint: { fontSize: FontSize.xs, color: Colors.muted, marginBottom: Spacing.sm },
  addChildButton: {
    borderWidth: 1.5,
    borderColor: Colors.forestGreen,
    borderRadius: Radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    borderStyle: 'dashed',
  },
  addChildText: { fontSize: FontSize.md, color: Colors.forestGreen, fontWeight: '600' },
  errorText: { fontSize: FontSize.sm, color: Colors.danger, textAlign: 'center', marginBottom: Spacing.sm },
});
