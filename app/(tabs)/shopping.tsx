import { useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  SectionList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../../lib/AuthContext';
import { useGaps } from '../../hooks/useGaps';
import { getShoppingList } from '../../services/gaps';
import LogItemModal from '../../components/LogItemModal';
import { Colors, Spacing, FontSize, Radius } from '../../constants/theme';
import { GapRow } from '../../types';

export default function ShoppingScreen() {
  const insets = useSafeAreaInsets();
  const { household } = useAuth();
  const { gaps, loading, refresh } = useGaps(household?.id ?? null);
  const [logItem, setLogItem] = useState<GapRow | null>(null);

  const shoppingList = getShoppingList(gaps);

  // Group by size label
  const sizeMap = new Map<string, GapRow[]>();
  for (const row of shoppingList) {
    if (!sizeMap.has(row.size_label)) sizeMap.set(row.size_label, []);
    sizeMap.get(row.size_label)!.push(row);
  }
  const sections = Array.from(sizeMap.entries()).map(([size, data]) => ({ title: size, data }));

  const totalItems = shoppingList.length;
  const totalSizes = sizeMap.size;

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Shopping List</Text>
        {totalItems > 0 && (
          <Text style={styles.summary}>
            {totalItems} item{totalItems !== 1 ? 's' : ''} across {totalSizes} size{totalSizes !== 1 ? 's' : ''}
          </Text>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.forestGreen} />
        </View>
      ) : shoppingList.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>Nothing to find</Text>
          <Text style={styles.emptyBody}>No thrift-eligible gaps right now.</Text>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => `${item.item_type_id}-${item.size_id}`}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.forestGreen} />
          }
          contentContainerStyle={styles.listContent}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionHeaderText}>{section.title}</Text>
            </View>
          )}
          renderItem={({ item }) => (
            <TouchableOpacity style={styles.row} onPress={() => setLogItem(item)} activeOpacity={0.7}>
              <View style={styles.rowLeft}>
                <Text style={styles.rowLabel}>{item.item_type_label}</Text>
                <View style={styles.rowMeta}>
                  <View style={styles.thriftBadge}>
                    <Text style={styles.thriftBadgeText}>thrift ok</Text>
                  </View>
                </View>
              </View>
              <View style={styles.rowRight}>
                <Text style={styles.fraction}>{item.have}/{item.target}</Text>
                <View style={styles.gapBadge}>
                  <Text style={styles.gapBadgeText}>need {item.gap}</Text>
                </View>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {logItem && household && (
        <LogItemModal
          visible={!!logItem}
          onClose={() => setLogItem(null)}
          onSaved={refresh}
          householdId={household.id}
          prefillItemTypeId={logItem.item_type_id}
          prefillItemTypeLabel={logItem.item_type_label}
          prefillSizeId={logItem.size_id}
          prefillSizeLabel={logItem.size_label}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream },
  header: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.charcoal },
  summary: { fontSize: FontSize.sm, color: Colors.muted, marginTop: 2 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.charcoal, marginBottom: Spacing.xs },
  emptyBody: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center' },
  listContent: { paddingHorizontal: Spacing.md, paddingBottom: 40 },
  sectionHeader: {
    backgroundColor: Colors.cream,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
    paddingHorizontal: Spacing.xs,
  },
  sectionHeaderText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  row: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    padding: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.xs,
  },
  rowLeft: { flex: 1, gap: 6 },
  rowLabel: { fontSize: FontSize.md, fontWeight: '600', color: Colors.charcoal },
  rowMeta: { flexDirection: 'row', gap: Spacing.xs },
  thriftBadge: {
    backgroundColor: Colors.amber + '22',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  thriftBadgeText: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.amber },
  rowRight: { alignItems: 'flex-end', gap: 4 },
  fraction: { fontSize: FontSize.sm, color: Colors.muted },
  gapBadge: {
    backgroundColor: Colors.forestGreen + '15',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  gapBadgeText: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.forestGreen },
});
