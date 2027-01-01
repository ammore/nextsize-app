import { useState, useEffect, useMemo } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  PickedPhoto,
  MatchCandidateItem,
  PhotoMatchResult,
  pickPhotosFromLibrary,
  takePhotoWithCamera,
  matchPhotosWithAI,
  uploadItemPhoto,
} from '../services/photos';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  scopedItemIds?: string[];
  subtitle?: string;
  unphotographedCount?: number;
}

type Stage = 'pick' | 'review';

interface ReviewRow {
  photo: PickedPhoto;
  itemId: string | null;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

const MAX_PHOTOS = 12;

export default function PhotoMatchModal({
  visible,
  onClose,
  onSaved,
  scopedItemIds,
  subtitle,
  unphotographedCount = 0,
}: Props) {
  const [stage, setStage] = useState<Stage>('pick');
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [candidates, setCandidates] = useState<MatchCandidateItem[]>([]);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [matching, setMatching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickerPhotoId, setPickerPhotoId] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setStage('pick');
      setPhotos([]);
      setCandidates([]);
      setRows([]);
      setMatching(false);
      setSaving(false);
      setUploadProgress(null);
      setError(null);
      setPickerPhotoId(null);
    }
  }, [visible]);

  const candidateById = useMemo(() => {
    const map = new Map<string, MatchCandidateItem>();
    for (const c of candidates) map.set(c.id, c);
    return map;
  }, [candidates]);

  const assignedCount = useMemo(
    () => rows.filter((r) => Boolean(r.itemId)).length,
    [rows]
  );

  const needsReviewCount = useMemo(
    () => rows.filter((r) => !r.itemId || r.confidence !== 'high').length,
    [rows]
  );

  const handleChooseFromLibrary = async () => {
    setError(null);
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`You can match up to ${MAX_PHOTOS} photos per batch.`);
      return;
    }
    try {
      const picked = await pickPhotosFromLibrary({
        multiple: true,
        selectionLimit: remaining,
      });
      if (picked.length > 0) {
        setPhotos((prev) => [...prev, ...picked].slice(0, MAX_PHOTOS));
      }
    } catch (e: any) {
      setError(e?.message ?? 'Could not open photo library');
    }
  };

  const handleTakePhoto = async () => {
    setError(null);
    if (photos.length >= MAX_PHOTOS) {
      setError(`You can match up to ${MAX_PHOTOS} photos per batch.`);
      return;
    }
    try {
      const photo = await takePhotoWithCamera();
      if (photo) {
        setPhotos((prev) => [...prev, photo].slice(0, MAX_PHOTOS));
      }
    } catch (e: any) {
      setError(e?.message ?? 'Could not open camera');
    }
  };

  const removePickedPhoto = (photoId: string) => {
    setPhotos((prev) => prev.filter((p) => p.id !== photoId));
  };

  const handleMatchWithAI = async () => {
    if (photos.length === 0) return;
    setMatching(true);
    setError(null);
    try {
      const includeWithPhotos = !scopedItemIds?.length && unphotographedCount === 0;
      const result = await matchPhotosWithAI(photos, {
        itemIds: scopedItemIds?.length ? scopedItemIds : undefined,
        includeWithPhotos,
      });

      const matchByPhotoId = new Map<string, PhotoMatchResult>();
      for (const m of result.matches ?? []) {
        matchByPhotoId.set(m.photoId, m);
      }

      setCandidates(result.candidates ?? []);
      setRows(
        photos.map((photo) => {
          const m = matchByPhotoId.get(photo.id);
          return {
            photo,
            itemId: m?.itemId ?? null,
            confidence: m?.confidence ?? 'low',
            reason: m?.reason ?? 'No matching item found',
          };
        })
      );
      setStage('review');
    } catch (e: any) {
      setError(e?.message ?? 'Failed to match photos with AI');
    } finally {
      setMatching(false);
    }
  };

  const assignItemToPhoto = (photoId: string, newItemId: string | null) => {
    setRows((prev) =>
      prev.map((row) => {
        if (row.photo.id === photoId) {
          return {
            ...row,
            itemId: newItemId,
            confidence: newItemId ? 'high' : 'low',
            reason: newItemId ? 'Selected manually' : 'Skipped — photo will not be uploaded',
          };
        }
        // Keep 1-to-1 assignments clean: if another photo had this item, unassign it
        if (newItemId && row.itemId === newItemId) {
          return {
            ...row,
            itemId: null,
            confidence: 'low',
            reason: 'Reassigned to another photo',
          };
        }
        return row;
      })
    );
    setPickerPhotoId(null);
  };

  const handleSaveMatches = async () => {
    const toUpload = rows.filter((r): r is ReviewRow & { itemId: string } => Boolean(r.itemId));
    if (toUpload.length === 0) {
      onClose();
      return;
    }

    setSaving(true);
    setError(null);
    setUploadProgress({ done: 0, total: toUpload.length });

    try {
      for (let i = 0; i < toUpload.length; i++) {
        const row = toUpload[i];
        await uploadItemPhoto(row.itemId, row.photo.uri);
        setUploadProgress({ done: i + 1, total: toUpload.length });
      }
      onSaved();
      onClose();
    } catch (e: any) {
      setError(e?.message ?? 'Failed to upload matched photos');
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
  };

  const contextMessage = subtitle
    ? subtitle
    : scopedItemIds?.length
      ? `Upload photos for the ${scopedItemIds.length} item${scopedItemIds.length === 1 ? '' : 's'} you just logged — AI will match each one automatically.`
      : unphotographedCount > 0
        ? `Upload photos to match against your ${unphotographedCount} item${unphotographedCount === 1 ? '' : 's'} missing photos.`
        : 'All items already have photos — matching will let you update existing item photos.';

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.header}>
        {stage === 'review' ? (
          <TouchableOpacity onPress={() => { setStage('pick'); setPickerPhotoId(null); }} disabled={saving}>
            <Text style={styles.cancel}>← Back</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={onClose} disabled={matching}>
            <Text style={styles.cancel}>Cancel</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.title}>
          {stage === 'pick' ? 'Add & Match Photos' : `Review Matches (${assignedCount})`}
        </Text>

        {stage === 'review' ? (
          <TouchableOpacity onPress={handleSaveMatches} disabled={saving || assignedCount === 0}>
            {saving ? (
              <ActivityIndicator color={Colors.forestGreen} />
            ) : (
              <Text style={[styles.save, assignedCount === 0 && styles.saveDisabled]}>
                Save ({assignedCount})
              </Text>
            )}
          </TouchableOpacity>
        ) : (
          <View style={{ width: 64 }} />
        )}
      </View>

      {stage === 'pick' ? (
        <ScrollView style={styles.body} contentContainerStyle={styles.pickContent}>
          <View style={styles.infoCard}>
            <Text style={styles.infoTitle}>AI Photo Matching</Text>
            <Text style={styles.infoText}>{contextMessage}</Text>
          </View>

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.sourceButton} onPress={handleChooseFromLibrary} disabled={matching}>
              <Ionicons name="images-outline" size={28} color={Colors.forestGreen} style={{ marginBottom: 2 }} />
              <Text style={styles.sourceButtonText}>Choose Photos</Text>
              <Text style={styles.sourceButtonSub}>Multi-select up to {MAX_PHOTOS}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.sourceButton} onPress={handleTakePhoto} disabled={matching}>
              <Ionicons name="camera-outline" size={28} color={Colors.forestGreen} style={{ marginBottom: 2 }} />
              <Text style={styles.sourceButtonText}>Take Photo</Text>
              <Text style={styles.sourceButtonSub}>Snap & add to batch</Text>
            </TouchableOpacity>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {photos.length > 0 ? (
            <View style={styles.traySection}>
              <View style={styles.trayHeader}>
                <Text style={styles.trayLabel}>
                  Selected ({photos.length}/{MAX_PHOTOS})
                </Text>
                <TouchableOpacity onPress={() => setPhotos([])} disabled={matching}>
                  <Text style={styles.clearText}>Clear all</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.photoGrid}>
                {photos.map((photo) => (
                  <View key={photo.id} style={styles.photoTile}>
                    <Image source={{ uri: photo.uri }} style={styles.photoTileImage} />
                    <TouchableOpacity
                      style={styles.removeTileButton}
                      onPress={() => removePickedPhoto(photo.id)}
                      disabled={matching}
                    >
                      <Text style={styles.removeTileText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.primaryButton, matching && styles.primaryButtonDisabled]}
                onPress={handleMatchWithAI}
                disabled={matching}
              >
                {matching ? (
                  <View style={styles.buttonLoadingRow}>
                    <ActivityIndicator color={Colors.white} />
                    <Text style={styles.primaryButtonText}>Matching with AI…</Text>
                  </View>
                ) : (
                  <Text style={styles.primaryButtonText}>
                    Match {photos.length} {photos.length === 1 ? 'Photo' : 'Photos'} with AI →
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyTray}>
              <Ionicons name="images-outline" size={34} color={Colors.muted} style={{ marginBottom: 4 }} />
              <Text style={styles.emptyTrayTitle}>No photos selected yet</Text>
              <Text style={styles.emptyTrayHint}>
                Select photos of your items and AI will pair each photo with the right item in your inventory.
              </Text>
            </View>
          )}
        </ScrollView>
      ) : (
        <ScrollView style={styles.body} contentContainerStyle={styles.reviewContent}>
          {uploadProgress ? (
            <View style={styles.progressBanner}>
              <ActivityIndicator color={Colors.forestGreen} size="small" />
              <Text style={styles.progressBannerText}>
                Uploading {uploadProgress.done} of {uploadProgress.total} photos…
              </Text>
            </View>
          ) : null}

          {needsReviewCount > 0 ? (
            <View style={styles.reviewBanner}>
              <Text style={styles.reviewBannerText}>
                {needsReviewCount} {needsReviewCount === 1 ? 'photo needs' : 'photos need'} a quick check — tap "Change item" to reassign or "Skip" to leave out.
              </Text>
            </View>
          ) : (
            <Text style={styles.allGoodHint}>
              All matches look great! Tap Save ({assignedCount}) to attach these photos.
            </Text>
          )}

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {candidates.length === 0 ? (
            <View style={styles.emptyTray}>
              <Text style={styles.emptyTrayTitle}>No candidate items found</Text>
              <Text style={styles.emptyTrayHint}>Log at least one inventory item first, then match photos to it.</Text>
            </View>
          ) : null}

          {rows.map((row) => {
            const matchedItem = row.itemId ? candidateById.get(row.itemId) : null;
            const isPicking = pickerPhotoId === row.photo.id;
            const badgeStyle =
              !matchedItem
                ? styles.badgeNone
                : row.confidence === 'high'
                  ? styles.badgeHigh
                  : styles.badgeMedium;
            const badgeTextStyle =
              !matchedItem
                ? styles.badgeTextNone
                : row.confidence === 'high'
                  ? styles.badgeTextHigh
                  : styles.badgeTextMedium;
            const badgeLabel = !matchedItem
              ? 'No match'
              : row.confidence === 'high'
                ? 'High match'
                : 'Check match';

            return (
              <View
                key={row.photo.id}
                style={[
                  styles.matchCard,
                  !matchedItem && styles.matchCardUnmatched,
                  matchedItem && row.confidence !== 'high' && styles.matchCardCheck,
                ]}
              >
                <View style={styles.matchTopRow}>
                  <Image source={{ uri: row.photo.uri }} style={styles.reviewThumb} />
                  <View style={styles.matchDetails}>
                    <View style={[styles.badge, badgeStyle]}>
                      <Text style={[styles.badgeText, badgeTextStyle]}>{badgeLabel}</Text>
                    </View>

                    {matchedItem ? (
                      <>
                        <Text style={styles.matchedTitle} numberOfLines={2}>
                          {matchedItem.itemType} · {matchedItem.size}
                        </Text>
                        <Text style={styles.matchedMeta} numberOfLines={1}>
                          {matchedItem.brand} · {matchedItem.condition.replace('_', ' ')}
                        </Text>
                        {matchedItem.notes ? (
                          <Text style={styles.matchedNotes} numberOfLines={2}>
                            {matchedItem.notes}
                          </Text>
                        ) : null}
                      </>
                    ) : (
                      <Text style={styles.unmatchedTitle}>Unassigned (won't be uploaded)</Text>
                    )}

                    <Text style={styles.reasonText} numberOfLines={2}>
                      {row.reason}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={styles.changeButton}
                    onPress={() => setPickerPhotoId(isPicking ? null : row.photo.id)}
                    disabled={saving}
                  >
                    <Text style={styles.changeButtonText}>
                      {isPicking ? 'Close picker' : matchedItem ? 'Change item' : 'Pick an item'}
                    </Text>
                  </TouchableOpacity>

                  {matchedItem ? (
                    <TouchableOpacity
                      style={styles.skipButton}
                      onPress={() => assignItemToPhoto(row.photo.id, null)}
                      disabled={saving}
                    >
                      <Text style={styles.skipButtonText}>Skip photo</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>

                {isPicking ? (
                  <View style={styles.inlinePicker}>
                    <Text style={styles.inlinePickerTitle}>Choose matching item:</Text>
                    {candidates.map((cand) => {
                      const assignedElsewhere = rows.some(
                        (other) => other.photo.id !== row.photo.id && other.itemId === cand.id
                      );
                      const isSelected = row.itemId === cand.id;
                      return (
                        <TouchableOpacity
                          key={cand.id}
                          style={[
                            styles.candidateOption,
                            isSelected && styles.candidateOptionActive,
                          ]}
                          onPress={() => assignItemToPhoto(row.photo.id, cand.id)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.candidateTitle,
                                isSelected && styles.candidateTitleActive,
                              ]}
                            >
                              {cand.itemType} · {cand.size} ({cand.brand})
                            </Text>
                            {cand.notes ? (
                              <Text
                                style={[
                                  styles.candidateNotes,
                                  isSelected && styles.candidateNotesActive,
                                ]}
                                numberOfLines={1}
                              >
                                {cand.notes}
                              </Text>
                            ) : null}
                          </View>
                          {assignedElsewhere ? (
                            <Text style={styles.assignedTag}>In use</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            );
          })}

          {assignedCount > 0 ? (
            <TouchableOpacity
              style={[styles.primaryButton, saving && styles.primaryButtonDisabled]}
              onPress={handleSaveMatches}
              disabled={saving}
            >
              {saving ? (
                <View style={styles.buttonLoadingRow}>
                  <ActivityIndicator color={Colors.white} />
                  <Text style={styles.primaryButtonText}>
                    {uploadProgress
                      ? `Uploading ${uploadProgress.done}/${uploadProgress.total}…`
                      : 'Saving…'}
                  </Text>
                </View>
              ) : (
                <Text style={styles.primaryButtonText}>
                  Save {assignedCount} Matched {assignedCount === 1 ? 'Photo' : 'Photos'}
                </Text>
              )}
            </TouchableOpacity>
          ) : null}
        </ScrollView>
      )}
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
  cancel: { fontSize: FontSize.md, color: Colors.muted, minWidth: 64 },
  save: { fontSize: FontSize.md, color: Colors.forestGreen, fontWeight: '700', minWidth: 64, textAlign: 'right' },
  saveDisabled: { color: Colors.border },
  body: { flex: 1, backgroundColor: Colors.cream },
  pickContent: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: 60 },
  infoCard: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: 4,
  },
  infoTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },
  infoText: { fontSize: FontSize.sm, color: Colors.muted, lineHeight: 20 },
  actionRow: { flexDirection: 'row', gap: Spacing.sm },
  sourceButton: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  sourceButtonIcon: { fontSize: 28, marginBottom: 2 },
  sourceButtonText: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.charcoal },
  sourceButtonSub: { fontSize: FontSize.xs, color: Colors.muted, textAlign: 'center' },
  traySection: { gap: Spacing.md },
  trayHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  trayLabel: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.charcoal },
  clearText: { fontSize: FontSize.sm, color: Colors.danger, fontWeight: '600' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  photoTile: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  photoTileImage: { width: '100%', height: '100%' },
  removeTileButton: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeTileText: { color: Colors.white, fontSize: 12, fontWeight: '700' },
  emptyTray: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderStyle: 'dashed',
    padding: Spacing.xl,
    alignItems: 'center',
    gap: Spacing.xs,
    marginTop: Spacing.sm,
  },
  emptyTrayIcon: { fontSize: 32, marginBottom: 4 },
  emptyTrayTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },
  emptyTrayHint: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center', lineHeight: 20 },
  primaryButton: {
    backgroundColor: Colors.forestGreen,
    borderRadius: Radius.md,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xs,
  },
  primaryButtonDisabled: { opacity: 0.6 },
  primaryButtonText: { color: Colors.white, fontSize: FontSize.md, fontWeight: '700' },
  buttonLoadingRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  errorText: { fontSize: FontSize.sm, color: Colors.danger, textAlign: 'center' },
  reviewContent: { padding: Spacing.md, gap: Spacing.md, paddingBottom: 60 },
  progressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.forestGreen,
    padding: Spacing.sm,
  },
  progressBannerText: { fontSize: FontSize.sm, color: Colors.forestGreen, fontWeight: '600' },
  reviewBanner: {
    backgroundColor: '#FFF7EB',
    borderWidth: 1,
    borderColor: Colors.amber,
    borderRadius: Radius.md,
    padding: Spacing.sm,
  },
  reviewBannerText: { fontSize: FontSize.sm, color: '#8A5212', fontWeight: '600', lineHeight: 18 },
  allGoodHint: { fontSize: FontSize.sm, color: Colors.muted },
  matchCard: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  matchCardCheck: { borderColor: Colors.amber },
  matchCardUnmatched: { borderColor: Colors.danger },
  matchTopRow: { flexDirection: 'row', gap: Spacing.md },
  reviewThumb: {
    width: 84,
    height: 84,
    borderRadius: Radius.md,
    backgroundColor: Colors.cream,
  },
  matchDetails: { flex: 1, gap: 3 },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    marginBottom: 2,
  },
  badgeHigh: { backgroundColor: '#E7F4E9' },
  badgeMedium: { backgroundColor: '#FFF2DF' },
  badgeNone: { backgroundColor: '#FCEAEA' },
  badgeText: { fontSize: FontSize.xs, fontWeight: '700' },
  badgeTextHigh: { color: Colors.success },
  badgeTextMedium: { color: Colors.amber },
  badgeTextNone: { color: Colors.danger },
  matchedTitle: { fontSize: FontSize.md, fontWeight: '700', color: Colors.charcoal },
  matchedMeta: { fontSize: FontSize.xs, color: Colors.muted },
  matchedNotes: { fontSize: FontSize.xs, color: Colors.charcoal },
  unmatchedTitle: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.danger },
  reasonText: { fontSize: FontSize.xs, color: Colors.muted, fontStyle: 'italic', marginTop: 2 },
  cardActions: { flexDirection: 'row', gap: Spacing.sm, paddingTop: 2 },
  changeButton: {
    flex: 1,
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingVertical: Spacing.xs + 2,
    alignItems: 'center',
  },
  changeButtonText: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal },
  skipButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipButtonText: { fontSize: FontSize.sm, color: Colors.muted },
  inlinePicker: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: Spacing.sm,
    gap: Spacing.xs,
  },
  inlinePickerTitle: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.muted, marginBottom: 2 },
  candidateOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cream,
  },
  candidateOptionActive: {
    backgroundColor: Colors.forestGreen,
    borderColor: Colors.forestGreen,
  },
  candidateTitle: { fontSize: FontSize.sm, fontWeight: '600', color: Colors.charcoal },
  candidateTitleActive: { color: Colors.white },
  candidateNotes: { fontSize: FontSize.xs, color: Colors.muted },
  candidateNotesActive: { color: '#E4EDE0' },
  assignedTag: {
    fontSize: FontSize.xs,
    color: Colors.amber,
    fontWeight: '700',
  },
});
