import { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../lib/AuthContext';
import { useInventory } from '../../hooks/useInventory';
import { useStaples } from '../../hooks/useStaples';
import { useSizes } from '../../hooks/useSizes';
import LogItemModal from '../../components/LogItemModal';
import VoiceInventoryModal from '../../components/VoiceInventoryModal';
import PhotoMatchModal from '../../components/PhotoMatchModal';
import { deleteItem } from '../../services/inventory';
import { getLookups } from '../../services/lookups';
import { Colors, Spacing, FontSize, Radius } from '../../constants/theme';
import { Item } from '../../types';

const CONDITION_LABEL: Record<string, string> = {
  new: 'New',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor',
};

export default function InventoryScreen() {
  const insets = useSafeAreaInsets();
  const { household } = useAuth();
  const { items, loading, refresh } = useInventory(household?.id ?? null);
  const { staples } = useStaples(household?.id ?? null);
  const { labelFor: sizeLabel } = useSizes();
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [photoMatchOpen, setPhotoMatchOpen] = useState(false);
  const [photoMatchScopedIds, setPhotoMatchScopedIds] = useState<string[] | undefined>();
  const [editingItem, setEditingItem] = useState<Item | undefined>();
  const [logItemTypeId, setLogItemTypeId] = useState<string | undefined>();
  const [logItemTypeLabel, setLogItemTypeLabel] = useState<string | undefined>();
  const [lookups, setLookups] = useState<{
    brands: { id: string; label: string }[];
    sources: { id: string; label: string }[];
    itemTypes: { id: string; label: string }[];
    sizes: { id: string; label: string }[];
  }>({ brands: [], sources: [], itemTypes: [], sizes: [] });

  useEffect(() => {
    if (!household) return;
    getLookups()
      .then((data) => {
        setLookups({
          brands: data.brands ?? [],
          sources: data.sources ?? [],
          itemTypes: data.itemTypes ?? [],
          sizes: data.sizes ?? [],
        });
      })
      .catch(() => {});
  }, [household?.id]);

  // Build a label map for item types
  const itemTypeLabels = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of staples) map.set(s.id, s.label);
    return map;
  }, [staples]);

  const unphotographedCount = useMemo(
    () => items.filter((item) => !item.photo_url).length,
    [items]
  );

  const openPhotoMatchFromVoice = (savedIds: string[]) => {
    setVoiceModalOpen(false);
    setPhotoMatchScopedIds(savedIds);
    // Give iOS UIKit a brief moment to dismiss the voice sheet before presenting the next sheet
    setTimeout(() => setPhotoMatchOpen(true), Platform.OS === 'ios' ? 350 : 50);
  };

  // Group items by item_type_id
  const groups = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of items) {
      if (!map.has(item.item_type_id)) map.set(item.item_type_id, []);
      map.get(item.item_type_id)!.push(item);
    }
    return Array.from(map.entries()).map(([typeId, groupItems]) => ({
      typeId,
      label: itemTypeLabels.get(typeId) ?? 'Unknown',
      items: groupItems,
    }));
  }, [items, itemTypeLabels]);

  const openLogForType = (typeId: string, label: string) => {
    setEditingItem(undefined);
    setLogItemTypeId(typeId);
    setLogItemTypeLabel(label);
    setLogModalOpen(true);
  };

  const openEditItem = (item: Item) => {
    setEditingItem(item);
    setLogItemTypeId(undefined);
    setLogItemTypeLabel(undefined);
    setLogModalOpen(true);
  };

  const handleDelete = async (item: Item) => {
    if (Platform.OS === 'web') {
      if (!window.confirm('Remove this item from your inventory?')) return;
      await deleteItem(item.id);
      refresh();
    } else {
      const { Alert } = require('react-native');
      Alert.alert('Remove item', 'Remove this item from your inventory?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: async () => { await deleteItem(item.id); refresh(); } },
      ]);
    }
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + 16 }]}>
        <Text style={styles.title}>Inventory</Text>
        <View style={styles.headerButtons}>
          {items.length > 0 ? (
            <TouchableOpacity
              style={styles.micButton}
              onPress={() => {
                setPhotoMatchScopedIds(undefined);
                setPhotoMatchOpen(true);
              }}
              accessibilityLabel="Match photos with AI"
            >
              <Ionicons name="images-outline" size={18} color={Colors.forestGreen} />
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={styles.micButton}
            onPress={() => setVoiceModalOpen(true)}
            accessibilityLabel="Voice logging"
          >
            <Ionicons name="mic-outline" size={19} color={Colors.forestGreen} />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.addButton}
            onPress={() => {
              setLogItemTypeId(undefined);
              setLogItemTypeLabel(undefined);
              setLogModalOpen(true);
            }}
          >
            <Text style={styles.addButtonText}>+ Log item</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.forestGreen} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center}>
          <Text style={styles.emptyTitle}>No items yet</Text>
          <Text style={styles.emptyBody}>Tap "Log item" to add your first piece.</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl refreshing={loading} onRefresh={refresh} tintColor={Colors.forestGreen} />
          }
        >
          {groups.map((group) => (
            <View key={group.typeId} style={styles.group}>
              <View style={styles.groupHeader}>
                <Text style={styles.groupLabel}>{group.label}</Text>
                <TouchableOpacity
                  style={styles.groupAddButton}
                  onPress={() => openLogForType(group.typeId, group.label)}
                >
                  <Text style={styles.groupAddText}>+</Text>
                </TouchableOpacity>
              </View>
              {group.items.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  sizeLabel={sizeLabel(item.size_id)}
                  onEdit={() => openEditItem(item)}
                  onDelete={() => handleDelete(item)}
                />
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      {household && (
        <LogItemModal
          visible={logModalOpen}
          onClose={() => { setLogModalOpen(false); setEditingItem(undefined); }}
          onSaved={refresh}
          householdId={household.id}
          prefillItemTypeId={logItemTypeId}
          prefillItemTypeLabel={logItemTypeLabel}
          item={editingItem}
        />
      )}
      {household && (
        <VoiceInventoryModal
          visible={voiceModalOpen}
          onClose={() => setVoiceModalOpen(false)}
          onSaved={refresh}
          onMatchPhotos={openPhotoMatchFromVoice}
          householdId={household.id}
          brands={lookups.brands}
          sources={lookups.sources}
          itemTypes={lookups.itemTypes}
          sizes={lookups.sizes}
        />
      )}
      {household && (
        <PhotoMatchModal
          visible={photoMatchOpen}
          onClose={() => {
            setPhotoMatchOpen(false);
            setPhotoMatchScopedIds(undefined);
          }}
          onSaved={refresh}
          scopedItemIds={photoMatchScopedIds}
          unphotographedCount={unphotographedCount}
        />
      )}
    </View>
  );
}

function ItemCard({ item, sizeLabel, onEdit, onDelete }: { item: Item; sizeLabel: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <TouchableOpacity style={styles.card} onPress={onEdit} onLongPress={onDelete} activeOpacity={0.8}>
      <View style={styles.cardLeft}>
        {item.photo_signed_url ? (
          <Image source={{ uri: item.photo_signed_url }} style={styles.photoThumb} />
        ) : (
          <View style={styles.photoPlaceholder}>
            <Ionicons name="camera-outline" size={22} color={Colors.muted} />
          </View>
        )}
      </View>
      <View style={styles.cardBody}>
        <View style={styles.cardRow}>
          <View style={styles.sizePill}>
            <Text style={styles.sizePillText}>{sizeLabel}</Text>
          </View>
          <Text style={styles.conditionText}>{CONDITION_LABEL[item.condition] ?? item.condition}</Text>
        </View>
        {item.notes ? <Text style={styles.notes} numberOfLines={1}>{item.notes}</Text> : null}
        <Text style={styles.editHint}>Tap to edit · Hold to remove</Text>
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
  },
  title: { fontSize: FontSize.xxl, fontWeight: '700', color: Colors.charcoal },
  headerButtons: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  micButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonText: { fontSize: 18 },
  addButton: {
    backgroundColor: Colors.forestGreen,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
  },
  addButtonText: { color: Colors.white, fontWeight: '600', fontSize: FontSize.sm },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  emptyTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.charcoal, marginBottom: Spacing.xs },
  emptyBody: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center' },
  listContent: { padding: Spacing.md, paddingBottom: 40, gap: Spacing.lg },
  group: { gap: Spacing.xs },
  groupHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
    marginBottom: 4,
  },
  groupLabel: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
  groupAddButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: Colors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupAddText: { color: Colors.white, fontSize: 16, lineHeight: 20 },
  card: {
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    padding: Spacing.sm,
    gap: Spacing.sm,
  },
  cardLeft: {},
  photoPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: Radius.sm,
    backgroundColor: Colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  photoThumb: {
    width: 56,
    height: 56,
    borderRadius: Radius.sm,
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  photoPlaceholderText: { fontSize: 20 },
  cardBody: { flex: 1, justifyContent: 'center', gap: 4 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  sizePill: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  sizePillText: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.charcoal },
  conditionText: { fontSize: FontSize.xs, color: Colors.muted },
  notes: { fontSize: FontSize.xs, color: Colors.muted },
  editHint: { fontSize: 10, color: Colors.border, marginTop: 2 },
});
