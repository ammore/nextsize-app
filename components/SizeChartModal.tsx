import { useState } from 'react';
import {
  Modal,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';

type Tab = 'clothing' | 'shoes';

const CLOTHING_CHART = [
  { group: 'Baby',       size: 'Preemie',  age: 'Under 34 weeks' },
  { group: 'Baby',       size: 'Newborn',  age: 'Up to 1 month' },
  { group: 'Baby',       size: '0-3m',     age: '0–3 months' },
  { group: 'Baby',       size: '3-6m',     age: '3–6 months' },
  { group: 'Baby',       size: '6-9m',     age: '6–9 months' },
  { group: 'Baby',       size: '6-12m',    age: '6–12 months' },
  { group: 'Baby',       size: '12-18m',   age: '12–18 months' },
  { group: 'Baby',       size: '18-24m',   age: '18–24 months' },
  { group: 'Toddler',    size: '2T',       age: '2 years' },
  { group: 'Toddler',    size: '3T',       age: '3 years' },
  { group: 'Toddler',    size: '4T',       age: '4 years' },
  { group: 'Toddler',    size: '5T',       age: '4–5 years' },
  { group: 'Little Kid', size: '6',        age: '5–6 years' },
  { group: 'Little Kid', size: '7',        age: '6–7 years' },
  { group: 'Little Kid', size: '8',        age: '7–8 years' },
  { group: 'Big Kid',    size: '10',       age: '8–10 years' },
  { group: 'Big Kid',    size: '12',       age: '10–12 years' },
  { group: 'Big Kid',    size: '14',       age: '12–13 years' },
  { group: 'Big Kid',    size: '16',       age: '13–14 years' },
  { group: 'Big Kid',    size: '18',       age: '14–15 years' },
];

const SHOE_CHART = [
  { group: 'Infant',     us: '1',    uk: '0.5', eu: '16', age: '0–3 months' },
  { group: 'Infant',     us: '2',    uk: '1',   eu: '17', age: '3–6 months' },
  { group: 'Infant',     us: '3',    uk: '2',   eu: '18', age: '6–9 months' },
  { group: 'Infant',     us: '4',    uk: '3',   eu: '19', age: '9–12 months' },
  { group: 'Toddler',    us: '5',    uk: '4',   eu: '21', age: '12–18 months' },
  { group: 'Toddler',    us: '6',    uk: '5',   eu: '22', age: '18–24 months' },
  { group: 'Toddler',    us: '7',    uk: '6',   eu: '23', age: '2–2.5 years' },
  { group: 'Toddler',    us: '8',    uk: '7',   eu: '25', age: '2.5–3 years' },
  { group: 'Little Kid', us: '9',    uk: '8',   eu: '26', age: '3–3.5 years' },
  { group: 'Little Kid', us: '10',   uk: '9',   eu: '27', age: '3.5–4 years' },
  { group: 'Little Kid', us: '11',   uk: '10',  eu: '28', age: '4–5 years' },
  { group: 'Little Kid', us: '12',   uk: '11',  eu: '30', age: '5–5.5 years' },
  { group: 'Little Kid', us: '12.5', uk: '11.5',eu: '30', age: '5.5 years' },
  { group: 'Little Kid', us: '13',   uk: '12',  eu: '31', age: '5.5–6 years' },
  { group: 'Little Kid', us: '13.5', uk: '12.5',eu: '31', age: '6 years' },
  { group: 'Big Kid',    us: '1Y',   uk: '13',  eu: '32', age: '6–7 years' },
  { group: 'Big Kid',    us: '2Y',   uk: '1',   eu: '33', age: '7–8 years' },
  { group: 'Big Kid',    us: '3Y',   uk: '2',   eu: '35', age: '8–9 years' },
  { group: 'Big Kid',    us: '4Y',   uk: '3',   eu: '36', age: '9–10 years' },
];

const GROUP_COLORS: Record<string, string> = {
  Baby: Colors.forestGreen + '18',
  Infant: Colors.forestGreen + '18',
  Toddler: Colors.amber + '18',
  'Little Kid': Colors.forestGreenLight + '18',
  'Big Kid': Colors.border,
};

interface Props {
  visible: boolean;
  onClose: () => void;
  initialTab?: Tab;
}

export default function SizeChartModal({ visible, onClose, initialTab = 'shoes' }: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.header}>
        <Text style={styles.title}>Size Chart</Text>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.close}>Done</Text>
        </TouchableOpacity>
      </View>

      {/* Tabs */}
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, tab === 'clothing' && styles.tabActive]}
          onPress={() => setTab('clothing')}
        >
          <Text style={[styles.tabText, tab === 'clothing' && styles.tabTextActive]}>Clothing (US)</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, tab === 'shoes' && styles.tabActive]}
          onPress={() => setTab('shoes')}
        >
          <Text style={[styles.tabText, tab === 'shoes' && styles.tabTextActive]}>Shoes (US)</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.tableContainer}>
        {tab === 'clothing' ? (
          <>
            <View style={styles.tableHeader}>
              <Text style={[styles.colHeader, styles.colGroup]}>Group</Text>
              <Text style={[styles.colHeader, styles.colSize]}>US Size</Text>
              <Text style={[styles.colHeader, styles.colAge]}>Approx. Age</Text>
            </View>
            {CLOTHING_CHART.map((row, i) => (
              <View
                key={i}
                style={[styles.tableRow, { backgroundColor: GROUP_COLORS[row.group] ?? Colors.white }]}
              >
                <Text style={[styles.cell, styles.colGroup, styles.groupText]}>{row.group}</Text>
                <Text style={[styles.cell, styles.colSize, styles.sizeText]}>{row.size}</Text>
                <Text style={[styles.cell, styles.colAge]}>{row.age}</Text>
              </View>
            ))}
          </>
        ) : (
          <>
            <View style={styles.tableHeader}>
              <Text style={[styles.colHeader, styles.colGroup]}>Group</Text>
              <Text style={[styles.colHeader, styles.colUs]}>US</Text>
              <Text style={[styles.colHeader, styles.colUk]}>UK</Text>
              <Text style={[styles.colHeader, styles.colEu]}>EU</Text>
              <Text style={[styles.colHeader, styles.colAge]}>Approx. Age</Text>
            </View>
            {SHOE_CHART.map((row, i) => (
              <View
                key={i}
                style={[styles.tableRow, { backgroundColor: GROUP_COLORS[row.group] ?? Colors.white }]}
              >
                <Text style={[styles.cell, styles.colGroup, styles.groupText]}>{row.group}</Text>
                <Text style={[styles.cell, styles.colUs, styles.sizeText]}>{row.us}</Text>
                <Text style={[styles.cell, styles.colUk]}>{row.uk}</Text>
                <Text style={[styles.cell, styles.colEu]}>{row.eu}</Text>
                <Text style={[styles.cell, styles.colAge]}>{row.age}</Text>
              </View>
            ))}
          </>
        )}
        <Text style={styles.disclaimer}>
          Ages are approximate. Sizing varies by brand.
        </Text>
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
  title: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.charcoal },
  close: { fontSize: FontSize.md, color: Colors.forestGreen, fontWeight: '600' },
  tabs: {
    flexDirection: 'row',
    backgroundColor: Colors.white,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tab: {
    flex: 1,
    paddingVertical: Spacing.sm,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: { borderBottomColor: Colors.forestGreen },
  tabText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.muted },
  tabTextActive: { color: Colors.forestGreen },
  tableContainer: { paddingBottom: 40 },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: Colors.forestGreen,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  colHeader: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.white, textTransform: 'uppercase' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  cell: { fontSize: FontSize.sm, color: Colors.charcoal },
  groupText: { color: Colors.muted, fontSize: FontSize.xs, fontWeight: '600' },
  sizeText: { fontWeight: '700', color: Colors.charcoal },
  colGroup: { flex: 2 },
  colSize: { flex: 1.5 },
  colUs: { flex: 1 },
  colUk: { flex: 1 },
  colEu: { flex: 1 },
  colAge: { flex: 2.5 },
  disclaimer: {
    fontSize: FontSize.xs,
    color: Colors.muted,
    textAlign: 'center',
    padding: Spacing.lg,
  },
});
