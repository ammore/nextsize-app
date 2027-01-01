import { useState, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../../lib/AuthContext';
import { useChildren } from '../../hooks/useChildren';
import { useGaps } from '../../hooks/useGaps';
import { getShoppingList } from '../../services/gaps';
import LogItemModal from '../../components/LogItemModal';
import { Colors, Spacing, FontSize, Radius } from '../../constants/theme';
import { GapRow } from '../../types';

export default function GapsScreen() {
  const insets = useSafeAreaInsets();
  const { household } = useAuth();
  const { children, loading: childrenLoading } = useChildren(household?.id ?? null);
  const [selectedChildId, setSelectedChildId] = useState<string | undefined>(undefined);
  const { gaps, loading: gapsLoading, refresh } = useGaps(household?.id ?? null, selectedChildId);
  const [logItem, setLogItem] = useState<GapRow | null>(null);

  const loading = childrenLoading || gapsLoading;
  const shoppingCount = getShoppingList(gaps).length;

  // Auto-select first child on load
  useEffect(() => {
    if (children.length > 0 && selectedChildId === undefined) {
      setSelectedChildId(children[0].id);
    }
  }, [children, selectedChildId]);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Gap Analysis</Text>
        {shoppingCount > 0 && (
          <TouchableOpacity onPress={() => router.push('/(tabs)/shopping')}>
            <Text style={styles.shoppingLink}>{shoppingCount} to find →</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Child filter */}
      {children.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.childFilterRow}
          contentContainerStyle={styles.childFilterContent}
        >
          {children.map((child) => (
            <TouchableOpacity
              key={child.id}
              style={[styles.childPill, selectedChildId === child.id && styles.childPillActive]}
              onPress={() => setSelectedChildId(child.id)}
            >
              <Text
                style={[styles.childPillText, selectedChildId === child.id && styles.childPillTextActive]}
              >
                {child.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Gap rows */}
      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.forestGreen} />
        </View>
      ) : gaps.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>All caught up</Text>
          <Text style={styles.emptyBody}>No gaps for the selected size window.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.forestGreen} />}
        >
          {gaps.map((gap, i) => (
            <GapRowItem key={`${gap.item_type_id}-${gap.size_id}`} gap={gap} onLog={() => setLogItem(gap)} />
          ))}
        </ScrollView>
      )}

      {/* Log item modal */}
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

function GapRowItem({ gap, onLog }: { gap: GapRow; onLog: () => void }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onLog} activeOpacity={0.7}>
      <View style={styles.rowLeft}>
        <Text style={styles.rowLabel}>{gap.item_type_label}</Text>
        <View style={styles.rowMeta}>
          <View style={styles.sizePill}>
            <Text style={styles.sizePillText}>{gap.size_label}</Text>
          </View>
          {gap.thrift_ok && (
            <View style={styles.thriftBadge}>
              <Text style={styles.thriftBadgeText}>thrift ok</Text>
            </View>
          )}
        </View>
      </View>
      <View style={styles.rowRight}>
        <Text style={styles.fraction}>
          {gap.have}/{gap.target}
        </Text>
        <View style={styles.gapBadge}>
          <Text style={styles.gapBadgeText}>need {gap.gap}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.cream },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.cream,
  },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.charcoal },
  shoppingLink: { fontSize: FontSize.sm, color: Colors.forestGreen, fontWeight: '600' },
  childFilterRow: {
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: Spacing.xs,
  },
  childFilterContent: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
    gap: Spacing.xs,
    alignItems: 'center',
  },
  childPill: {
    minHeight: 36,
    paddingHorizontal: Spacing.md,
    paddingVertical: 8,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  childPillActive: { backgroundColor: Colors.forestGreen, borderColor: Colors.forestGreen },
  childPillText: { fontSize: FontSize.sm, lineHeight: 18, fontWeight: '600', color: Colors.muted },
  childPillTextActive: { color: Colors.white },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.charcoal, marginBottom: Spacing.xs },
  emptyBody: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center' },
  listContent: { padding: Spacing.md, gap: Spacing.xs, paddingBottom: 40 },
  row: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    padding: Spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  rowLeft: { flex: 1, gap: 6 },
  rowLabel: { fontSize: FontSize.md, fontWeight: '600', color: Colors.charcoal },
  rowMeta: { flexDirection: 'row', gap: Spacing.xs, alignItems: 'center' },
  sizePill: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  sizePillText: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.charcoal },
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
