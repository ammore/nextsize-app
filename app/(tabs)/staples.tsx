import { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useAuth } from '../../lib/AuthContext';
import { useStaples } from '../../hooks/useStaples';
import {
  updateStaple,
  deleteStaple,
  getSizeTargets,
  upsertSizeTarget,
  deleteSizeTarget,
  getSystemStaples,
  addStapleFromLibrary,
} from '../../services/staples';
import { Colors, Spacing, FontSize, Radius } from '../../constants/theme';
import { ItemType, ItemTypeSizeTarget } from '../../types';
import { supabase } from '../../lib/supabase';

const CLOTHING_SIZES = [
  { id: '20000000-0000-0000-0000-000000000100', label: 'Preemie' },
  { id: '20000000-0000-0000-0000-000000000101', label: 'Newborn' },
  { id: '20000000-0000-0000-0000-000000000001', label: '0-3m' },
  { id: '20000000-0000-0000-0000-000000000002', label: '3-6m' },
  { id: '20000000-0000-0000-0000-000000000102', label: '6-9m' },
  { id: '20000000-0000-0000-0000-000000000003', label: '6-12m' },
  { id: '20000000-0000-0000-0000-000000000004', label: '12-18m' },
  { id: '20000000-0000-0000-0000-000000000005', label: '18-24m' },
  { id: '20000000-0000-0000-0000-000000000006', label: '2T' },
  { id: '20000000-0000-0000-0000-000000000007', label: '3T' },
  { id: '20000000-0000-0000-0000-000000000008', label: '4T' },
  { id: '20000000-0000-0000-0000-000000000009', label: '5T' },
  { id: '20000000-0000-0000-0000-000000000010', label: '6' },
  { id: '20000000-0000-0000-0000-000000000011', label: '7' },
  { id: '20000000-0000-0000-0000-000000000012', label: '8' },
  { id: '20000000-0000-0000-0000-000000000013', label: '10' },
  { id: '20000000-0000-0000-0000-000000000014', label: '12' },
  { id: '20000000-0000-0000-0000-000000000103', label: '14' },
  { id: '20000000-0000-0000-0000-000000000104', label: '16' },
  { id: '20000000-0000-0000-0000-000000000105', label: '18' },
];

// Group staples by category label
function groupByCategory(staples: ItemType[]) {
  const map = new Map<string, ItemType[]>();
  for (const s of staples) {
    const cat = (s as any).category?.label ?? 'other';
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat)!.push(s);
  }
  const order = ['outerwear', 'layers', 'tops', 'bottoms', 'swim', 'footwear'];
  return Array.from(map.entries()).sort(
    ([a], [b]) => (order.indexOf(a) ?? 99) - (order.indexOf(b) ?? 99)
  );
}

export default function StaplesScreen() {
  const insets = useSafeAreaInsets();
  const { household } = useAuth();
  const { staples, loading, refresh } = useStaples(household?.id ?? null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sizeTargets, setSizeTargets] = useState<Record<string, ItemTypeSizeTarget[]>>({});
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryItems, setLibraryItems] = useState<ItemType[]>([]);
  const [showBanner, setShowBanner] = useState(true);

  const grouped = useMemo(() => groupByCategory(staples), [staples]);

  const toggleExpand = async (staple: ItemType) => {
    if (expandedId === staple.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(staple.id);
    if (!sizeTargets[staple.id]) {
      const targets = await getSizeTargets(staple.id);
      setSizeTargets((prev) => ({ ...prev, [staple.id]: targets }));
    }
  };

  const handleQtyChange = async (staple: ItemType, delta: number) => {
    const newQty = Math.max(1, staple.default_target_qty + delta);
    await updateStaple(staple.id, { default_target_qty: newQty });
    refresh();
  };

  const handleThriftToggle = async (staple: ItemType) => {
    await updateStaple(staple.id, { thrift_ok: !staple.thrift_ok });
    refresh();
  };

  const handleDelete = async (staple: ItemType) => {
    if (Platform.OS === 'web') {
      if (!window.confirm(`Remove "${staple.label}" from your staples?`)) return;
      await deleteStaple(staple.id);
      refresh();
    } else {
      Alert.alert('Remove staple', `Remove "${staple.label}" from your staples?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: async () => { await deleteStaple(staple.id); refresh(); } },
      ]);
    }
  };

  const handleSizeTargetChange = async (
    staple: ItemType,
    sizeId: string,
    delta: number,
    currentOverride?: number
  ) => {
    const base = currentOverride ?? staple.default_target_qty;
    const newQty = Math.max(0, base + delta);
    if (newQty === 0) {
      await deleteSizeTarget(staple.id, sizeId);
    } else {
      await upsertSizeTarget(staple.id, sizeId, newQty);
    }
    const updated = await getSizeTargets(staple.id);
    setSizeTargets((prev) => ({ ...prev, [staple.id]: updated }));
  };

  const openLibrary = async () => {
    const items = await getSystemStaples();
    const existingLabels = new Set(staples.map((s) => s.label));
    setLibraryItems(items.filter((i) => !existingLabels.has(i.label)));
    setLibraryOpen(true);
  };

  const addFromLibrary = async (item: ItemType) => {
    if (!household) return;
    await addStapleFromLibrary(item.id, household.id);
    setLibraryItems((prev) => prev.filter((i) => i.id !== item.id));
    refresh();
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Staples</Text>
        <TouchableOpacity style={styles.addButton} onPress={openLibrary}>
          <Text style={styles.addButtonText}>+ Add</Text>
        </TouchableOpacity>
      </View>

      {showBanner && (
        <View style={styles.banner}>
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>Review your staples</Text>
            <Text style={styles.bannerBody}>These are the items you want to keep stocked. Adjust targets, then head to Gap Analysis to see what you need.</Text>
          </View>
          <View style={styles.bannerActions}>
            <TouchableOpacity style={styles.bannerButton} onPress={() => { setShowBanner(false); router.push('/(tabs)/gaps'); }}>
              <Text style={styles.bannerButtonText}>Go to gaps →</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setShowBanner(false)}>
              <Text style={styles.bannerDismiss}>Dismiss</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.forestGreen} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.forestGreen} />
          }
        >
          {grouped.map(([category, items]) => (
            <View key={category} style={styles.group}>
              <Text style={styles.categoryLabel}>{category}</Text>
              {items.map((staple) => (
                <StapleRow
                  key={staple.id}
                  staple={staple}
                  expanded={expandedId === staple.id}
                  sizeTargets={sizeTargets[staple.id] ?? []}
                  onToggle={() => toggleExpand(staple)}
                  onQtyChange={(delta) => handleQtyChange(staple, delta)}
                  onThriftToggle={() => handleThriftToggle(staple)}
                  onDelete={() => handleDelete(staple)}
                  onSizeTargetChange={(sizeId, delta, current) =>
                    handleSizeTargetChange(staple, sizeId, delta, current)
                  }
                />
              ))}
            </View>
          ))}

          {/* Library sheet inline */}
          {libraryOpen && (
            <View style={styles.library}>
              <View style={styles.libraryHeader}>
                <Text style={styles.libraryTitle}>Staples library</Text>
                <TouchableOpacity onPress={() => setLibraryOpen(false)}>
                  <Text style={styles.libraryClose}>Done</Text>
                </TouchableOpacity>
              </View>
              {libraryItems.length === 0 ? (
                <Text style={styles.libraryEmpty}>All staples already added.</Text>
              ) : (
                libraryItems.map((item) => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.libraryRow}
                    onPress={() => addFromLibrary(item)}
                  >
                    <Text style={styles.libraryRowLabel}>{item.label}</Text>
                    <Text style={styles.libraryRowAdd}>+ Add</Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function StapleRow({
  staple,
  expanded,
  sizeTargets,
  onToggle,
  onQtyChange,
  onThriftToggle,
  onDelete,
  onSizeTargetChange,
}: {
  staple: ItemType;
  expanded: boolean;
  sizeTargets: ItemTypeSizeTarget[];
  onToggle: () => void;
  onQtyChange: (delta: number) => void;
  onThriftToggle: () => void;
  onDelete: () => void;
  onSizeTargetChange: (sizeId: string, delta: number, current?: number) => void;
}) {
  const overrideMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of sizeTargets) map.set(t.size_id, t.target_qty);
    return map;
  }, [sizeTargets]);

  return (
    <View style={styles.stapleCard}>
      {/* Main row */}
      <TouchableOpacity style={styles.stapleRow} onPress={onToggle} activeOpacity={0.7}>
        <View style={styles.stapleLeft}>
          <Text style={styles.stapleLabel}>{staple.label}</Text>
          <View style={styles.stapleMeta}>
            {staple.thrift_ok && (
              <View style={styles.thriftBadge}>
                <Text style={styles.thriftBadgeText}>thrift ok</Text>
              </View>
            )}
            {!staple.per_child && (
              <View style={styles.sharedBadge}>
                <Text style={styles.sharedBadgeText}>shared</Text>
              </View>
            )}
          </View>
        </View>
        <View style={styles.qtyControl}>
          <TouchableOpacity
            style={styles.qtyButton}
            onPress={() => onQtyChange(-1)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.qtyButtonText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.qtyValue}>{staple.default_target_qty}</Text>
          <TouchableOpacity
            style={styles.qtyButton}
            onPress={() => onQtyChange(1)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.qtyButtonText}>+</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.expandChevron}>{expanded ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {/* Expanded: per-size overrides */}
      {expanded && (
        <View style={styles.sizeOverrides}>
          <Text style={styles.sizeOverridesLabel}>Per-size targets</Text>
          <View style={styles.sizeGrid}>
            {CLOTHING_SIZES.map((size) => {
              const override = overrideMap.get(size.id);
              const isOverridden = override !== undefined;
              const displayQty = isOverridden ? override : staple.default_target_qty;
              return (
                <View key={size.id} style={[styles.sizeCell, isOverridden && styles.sizeCellOverridden]}>
                  <Text style={[styles.sizeCellLabel, isOverridden && styles.sizeCellLabelOverridden]}>
                    {size.label}
                  </Text>
                  <View style={styles.sizeCellQty}>
                    <TouchableOpacity
                      onPress={() => onSizeTargetChange(size.id, -1, override)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Text style={styles.sizeCellBtn}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.sizeCellQtyText}>{displayQty}</Text>
                    <TouchableOpacity
                      onPress={() => onSizeTargetChange(size.id, 1, override)}
                      hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                    >
                      <Text style={styles.sizeCellBtn}>+</Text>
                    </TouchableOpacity>
                  </View>
                  {isOverridden && (
                    <TouchableOpacity onPress={() => onSizeTargetChange(size.id, 0, undefined)}>
                      <Text style={styles.resetText}>reset</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
          </View>
          <View style={styles.stapleActions}>
            <TouchableOpacity onPress={onThriftToggle} style={styles.actionButton}>
              <Text style={styles.actionButtonText}>
                {staple.thrift_ok ? 'Mark thrift not ok' : 'Mark thrift ok'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={onDelete} style={[styles.actionButton, styles.actionButtonDanger]}>
              <Text style={[styles.actionButtonText, styles.actionButtonTextDanger]}>Remove</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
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
  },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.charcoal },
  addButton: {
    backgroundColor: Colors.forestGreen,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  addButtonText: { color: Colors.white, fontWeight: '600', fontSize: FontSize.sm },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: Spacing.md, paddingBottom: 40, gap: Spacing.lg },
  group: { gap: Spacing.xs },
  categoryLabel: {
    fontSize: FontSize.xs,
    fontWeight: '700',
    color: Colors.muted,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: Spacing.xs,
    marginBottom: 2,
  },
  stapleCard: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  stapleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  stapleLeft: { flex: 1, gap: 4 },
  stapleLabel: { fontSize: FontSize.md, fontWeight: '600', color: Colors.charcoal },
  stapleMeta: { flexDirection: 'row', gap: Spacing.xs },
  thriftBadge: {
    backgroundColor: Colors.amber + '22',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  thriftBadgeText: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.amber },
  sharedBadge: {
    backgroundColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  sharedBadgeText: { fontSize: FontSize.xs, color: Colors.muted },
  qtyControl: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  qtyButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyButtonText: { fontSize: FontSize.md, color: Colors.charcoal, lineHeight: 20 },
  qtyValue: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal, minWidth: 20, textAlign: 'center' },
  expandChevron: { fontSize: FontSize.xs, color: Colors.muted, marginLeft: Spacing.xs },
  sizeOverrides: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    padding: Spacing.md,
    backgroundColor: Colors.cream,
    gap: Spacing.md,
  },
  sizeOverridesLabel: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  sizeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  sizeCell: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    padding: Spacing.xs,
    alignItems: 'center',
    minWidth: 56,
    gap: 2,
  },
  sizeCellOverridden: {
    borderColor: Colors.amber,
    backgroundColor: Colors.amber + '11',
  },
  sizeCellLabel: { fontSize: FontSize.xs, color: Colors.muted, fontWeight: '600' },
  sizeCellLabelOverridden: { color: Colors.amber },
  sizeCellQty: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sizeCellBtn: { fontSize: FontSize.sm, color: Colors.forestGreen, fontWeight: '700', paddingHorizontal: 2 },
  sizeCellQtyText: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.charcoal },
  resetText: { fontSize: 9, color: Colors.amber, fontWeight: '600' },
  stapleActions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  actionButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  actionButtonDanger: { borderColor: Colors.danger + '44' },
  actionButtonText: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.charcoal },
  actionButtonTextDanger: { color: Colors.danger },
  library: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.xs,
    marginTop: Spacing.md,
  },
  libraryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  libraryTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },
  libraryClose: { fontSize: FontSize.sm, color: Colors.forestGreen, fontWeight: '600' },
  libraryEmpty: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center', padding: Spacing.md },
  libraryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  libraryRowLabel: { fontSize: FontSize.sm, color: Colors.charcoal },
  libraryRowAdd: { fontSize: FontSize.sm, color: Colors.forestGreen, fontWeight: '700' },
  banner: {
    backgroundColor: Colors.forestGreen,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  bannerText: { gap: 2 },
  bannerTitle: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.white },
  bannerBody: { fontSize: FontSize.xs, color: Colors.white, opacity: 0.85, lineHeight: 18 },
  bannerActions: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  bannerButton: {
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  bannerButtonText: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.forestGreen },
  bannerDismiss: { fontSize: FontSize.xs, color: Colors.white, opacity: 0.75 },
});
