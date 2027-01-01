import { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addItem, updateItem } from '../services/inventory';
import { getLookups } from '../services/lookups';
import {
  pickPhotosFromLibrary,
  takePhotoWithCamera,
  uploadItemPhoto,
  removeItemPhoto,
} from '../services/photos';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';
import { FLAGS } from '../constants/flags';
import { Condition, Gender, Item } from '../types';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  householdId: string;
  prefillItemTypeId?: string;
  prefillItemTypeLabel?: string;
  prefillSizeId?: string;
  prefillSizeLabel?: string;
  item?: Item; // if provided, editing mode
}

const CONDITIONS: { value: Condition; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like new' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'poor', label: 'Poor' },
];

export default function LogItemModal({
  visible,
  onClose,
  onSaved,
  householdId,
  prefillItemTypeId,
  prefillItemTypeLabel,
  prefillSizeId,
  prefillSizeLabel,
  item,
}: Props) {
  const isEditing = !!item;
  const [brands, setBrands] = useState<{ id: string; label: string }[]>([]);
  const [sources, setSources] = useState<{ id: string; label: string }[]>([]);
  const [itemTypes, setItemTypes] = useState<{ id: string; label: string }[]>([]);
  const [sizes, setSizes] = useState<{ id: string; label: string }[]>([]);

  const [itemTypeId, setItemTypeId] = useState(prefillItemTypeId ?? '');
  const [sizeId, setSizeId] = useState(prefillSizeId ?? '');
  const [brandId, setBrandId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [condition, setCondition] = useState<Condition>('good');
  const [fitSizeId, setFitSizeId] = useState('');
  const [gender, setGender] = useState<Gender | null>(null);
  const [notes, setNotes] = useState('');
  const [localPhotoUri, setLocalPhotoUri] = useState<string | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sizeError, setSizeError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    // Edit mode pre-fills from item; add mode uses prefill props
    setItemTypeId(item?.item_type_id ?? prefillItemTypeId ?? '');
    setSizeId(item?.size_id ?? prefillSizeId ?? '');
    setBrandId(item?.brand_id ?? '');
    setSourceId(item?.source_id ?? '');
    setCondition(item?.condition ?? 'good');
    setFitSizeId(item?.fit_size_id ?? '');
    setGender(item?.gender ?? null);
    setNotes(item?.notes ?? '');
    setLocalPhotoUri(null);
    setPhotoRemoved(false);
    setError(null);
    loadLookups();
  }, [visible]);

  const displayedPhotoUri = localPhotoUri ?? (!photoRemoved ? item?.photo_signed_url ?? null : null);

  const handleChoosePhoto = async () => {
    setError(null);
    try {
      const picked = await pickPhotosFromLibrary({ multiple: false });
      if (picked[0]) {
        setLocalPhotoUri(picked[0].uri);
        setPhotoRemoved(false);
      }
    } catch (e: any) {
      setError(e?.message ?? 'Could not choose photo');
    }
  };

  const handleTakePhoto = async () => {
    setError(null);
    try {
      const photo = await takePhotoWithCamera();
      if (photo) {
        setLocalPhotoUri(photo.uri);
        setPhotoRemoved(false);
      }
    } catch (e: any) {
      setError(e?.message ?? 'Could not open camera');
    }
  };

  const handleRemovePhoto = () => {
    setLocalPhotoUri(null);
    setPhotoRemoved(true);
  };

  const loadLookups = async () => {
    try {
      const data = await getLookups();
      setBrands(data.brands ?? []);
      setSources(data.sources ?? []);
      setItemTypes(data.itemTypes ?? []);
      setSizes(data.sizes ?? []);
      setSizeError(null);
    } catch (e: any) {
      setSizeError(`Failed to load options: ${e?.message ?? 'unknown error'}`);
    }
  };

  const handleSave = async () => {
    if (!itemTypeId || !sizeId || !brandId || !sourceId) {
      const msg = 'Please fill in all required fields';
      if (Platform.OS === 'web') { setError(msg); return; }
      Alert.alert('Missing info', msg);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      if (isEditing) {
        await updateItem(item!.id, {
          item_type_id: itemTypeId,
          size_id: sizeId,
          fit_size_id: fitSizeId || null,
          brand_id: brandId,
          source_id: sourceId,
          condition,
          gender: FLAGS.GENDER ? gender : null,
          notes: notes.trim() || null,
        });
        if (localPhotoUri) {
          await uploadItemPhoto(item!.id, localPhotoUri);
        } else if (photoRemoved && item?.photo_url) {
          await removeItemPhoto(item!.id);
        }
      } else {
        const created = await addItem({
          household_id: householdId,
          item_type_id: itemTypeId,
          size_id: sizeId,
          fit_size_id: fitSizeId || null,
          brand_id: brandId,
          source_id: sourceId,
          condition,
          gender: FLAGS.GENDER ? gender : null,
          child_id: null,
          photo_url: null,
          notes: notes.trim() || null,
        });
        if (localPhotoUri) {
          await uploadItemPhoto(created.id, localPhotoUri);
        }
      }
      onSaved();
      onClose();
    } catch (e: any) {
      const msg = e.message ?? 'Failed to save item';
      if (Platform.OS === 'web') { setError(msg); } else { Alert.alert('Error', msg); }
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
        <Text style={styles.title}>{isEditing ? 'Edit Item' : 'Log Item'}</Text>
        <TouchableOpacity onPress={handleSave} disabled={saving}>
          {saving ? (
            <ActivityIndicator color={Colors.forestGreen} />
          ) : (
            <Text style={styles.save}>Save</Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {error && <Text style={styles.errorText}>{error}</Text>}

        {/* Photo */}
        <Text style={styles.label}>Photo <Text style={styles.labelOptional}>(optional)</Text></Text>
        <View style={styles.photoRow}>
          {displayedPhotoUri ? (
            <Image source={{ uri: displayedPhotoUri }} style={styles.photoPreview} />
          ) : (
            <View style={styles.photoEmpty}>
              <Ionicons name="camera-outline" size={28} color={Colors.muted} />
            </View>
          )}
          <View style={styles.photoActions}>
            <TouchableOpacity style={styles.photoButton} onPress={handleChoosePhoto} disabled={saving}>
              <Text style={styles.photoButtonText}>
                {displayedPhotoUri ? 'Replace photo' : 'Choose photo'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.photoButton} onPress={handleTakePhoto} disabled={saving}>
              <Text style={styles.photoButtonText}>Take photo</Text>
            </TouchableOpacity>
            {displayedPhotoUri ? (
              <TouchableOpacity style={styles.photoRemoveButton} onPress={handleRemovePhoto} disabled={saving}>
                <Text style={styles.photoRemoveText}>Remove</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        {/* Item type */}
        <Text style={styles.label}>Item type</Text>
        {prefillItemTypeId && !isEditing ? (
          <View style={styles.prefilled}>
            <Text style={styles.prefilledText}>{prefillItemTypeLabel}</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
            {itemTypes.map((t) => (
              <TouchableOpacity
                key={t.id}
                style={[styles.chip, itemTypeId === t.id && styles.chipActive]}
                onPress={() => setItemTypeId(t.id)}
              >
                <Text style={[styles.chipText, itemTypeId === t.id && styles.chipTextActive]}>
                  {t.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}

        {/* Size */}
        <Text style={styles.label}>Size</Text>
        {sizeError ? (
          <Text style={styles.errorText}>{sizeError}</Text>
        ) : prefillSizeId ? (
          <View style={styles.prefilled}>
            <Text style={styles.prefilledText}>{prefillSizeLabel}</Text>
          </View>
        ) : (
          <View style={styles.pills}>
            {sizes.map((s) => (
              <TouchableOpacity
                key={s.id}
                style={[styles.pill, sizeId === s.id && styles.pillActive]}
                onPress={() => setSizeId(s.id)}
              >
                <Text style={[styles.pillText, sizeId === s.id && styles.pillTextActive]}>
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
            {sizes.length === 0 && (
              <Text style={styles.errorText}>No sizes loaded — try reopening this screen.</Text>
            )}
          </View>
        )}

        {/* Actual fit size */}
        <Text style={styles.label}>Actual fit size <Text style={styles.labelOptional}>(optional — if different from tag)</Text></Text>
        <View style={styles.pills}>
          {[{ id: '', label: 'Same as tag' }, ...sizes].map((s) => (
            <TouchableOpacity
              key={s.id}
              style={[styles.pill, fitSizeId === s.id && styles.pillActive]}
              onPress={() => setFitSizeId(s.id)}
            >
              <Text style={[styles.pillText, fitSizeId === s.id && styles.pillTextActive]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Condition */}
        <Text style={styles.label}>Condition</Text>
        <View style={styles.pills}>
          {CONDITIONS.map((c) => (
            <TouchableOpacity
              key={c.value}
              style={[styles.pill, condition === c.value && styles.pillActive]}
              onPress={() => setCondition(c.value)}
            >
              <Text style={[styles.pillText, condition === c.value && styles.pillTextActive]}>
                {c.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Gender */}
        {FLAGS.GENDER && (
          <>
            <Text style={styles.label}>Gender</Text>
            <View style={styles.pills}>
              {([null, 'girls', 'boys', 'unisex'] as (Gender | null)[]).map((g) => (
                <TouchableOpacity
                  key={g ?? 'any'}
                  style={[styles.pill, gender === g && styles.pillActive]}
                  onPress={() => setGender(g)}
                >
                  <Text style={[styles.pillText, gender === g && styles.pillTextActive]}>
                    {g === null ? 'Any' : g.charAt(0).toUpperCase() + g.slice(1)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </>
        )}

        {/* Brand */}
        <Text style={styles.label}>Brand</Text>
        <View style={styles.pills}>
          {brands.map((b) => (
            <TouchableOpacity
              key={b.id}
              style={[styles.pill, brandId === b.id && styles.pillActive]}
              onPress={() => setBrandId(b.id)}
            >
              <Text style={[styles.pillText, brandId === b.id && styles.pillTextActive]}>
                {b.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Source */}
        <Text style={styles.label}>Where from</Text>
        <View style={styles.pills}>
          {sources.map((s) => (
            <TouchableOpacity
              key={s.id}
              style={[styles.pill, sourceId === s.id && styles.pillActive]}
              onPress={() => setSourceId(s.id)}
            >
              <Text style={[styles.pillText, sourceId === s.id && styles.pillTextActive]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Notes */}
        <Text style={styles.label}>Notes (optional)</Text>
        <TextInput
          style={styles.notesInput}
          value={notes}
          onChangeText={setNotes}
          placeholder="e.g. slight wear on knees"
          placeholderTextColor={Colors.muted}
          multiline
        />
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
  label: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal, marginTop: Spacing.md },
  labelOptional: { fontSize: FontSize.xs, fontWeight: '400', color: Colors.muted },
  prefilled: {
    backgroundColor: Colors.forestGreen,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    alignSelf: 'flex-start',
    marginTop: Spacing.xs,
  },
  prefilledText: { color: Colors.white, fontWeight: '600', fontSize: FontSize.sm },
  chipRow: { marginTop: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    marginRight: Spacing.xs,
  },
  chipActive: { backgroundColor: Colors.forestGreen, borderColor: Colors.forestGreen },
  chipText: { fontSize: FontSize.sm, color: Colors.charcoal },
  chipTextActive: { color: Colors.white, fontWeight: '600' },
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
  errorText: { fontSize: FontSize.xs, color: 'red', marginTop: 4 },
  notesInput: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    fontSize: FontSize.md,
    color: Colors.charcoal,
    minHeight: 80,
    textAlignVertical: 'top',
    marginTop: Spacing.xs,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginTop: Spacing.xs,
  },
  photoPreview: {
    width: 84,
    height: 84,
    borderRadius: Radius.md,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  photoEmpty: {
    width: 84,
    height: 84,
    borderRadius: Radius.md,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoEmptyIcon: { fontSize: 28 },
  photoActions: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  photoButton: {
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
  },
  photoButtonText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal },
  photoRemoveButton: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
  },
  photoRemoveText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.danger },
});
