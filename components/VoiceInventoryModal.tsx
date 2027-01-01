import { useState, useRef, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiFetch, ApiError } from '../lib/api';
import { addItem } from '../services/inventory';
import { createStaple } from '../services/staples';
import { bestMatchStaple, normalizeGender } from '../lib/matchStaple';
import {
  createSpeechRecognizer,
  isSpeechSupported,
  SpeechRecognizer,
} from '../lib/speechRecognition';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';
import { FLAGS } from '../constants/flags';
import { Condition, Gender } from '../types';

interface ParsedItem {
  name: string;
  brand: string | null;
  size: string | null;
  source: string | null;
  condition: Condition;
  description: string | null;
  gender: Gender | null;
  itemTypeId: string;
  sizeId: string;
  brandId: string;
  sourceId: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  onMatchPhotos?: (savedItemIds: string[]) => void;
  householdId: string;
  // lookup data
  brands: { id: string; label: string }[];
  sources: { id: string; label: string }[];
  itemTypes: { id: string; label: string }[];
  sizes: { id: string; label: string }[];
}

type Screen = 'record' | 'review' | 'saved';


export default function VoiceInventoryModal({
  visible, onClose, onSaved, onMatchPhotos, householdId,
  brands, sources, itemTypes, sizes,
}: Props) {
  const [screen, setScreen] = useState<Screen>('record');
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [savedItemIds, setSavedItemIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newStapleIndex, setNewStapleIndex] = useState<number | null>(null);
  const [newStapleName, setNewStapleName] = useState('');
  const [creatingStaple, setCreatingStaple] = useState(false);
  // Staples created inline during this session (not yet in itemTypes prop)
  const [extraItemTypes, setExtraItemTypes] = useState<{ id: string; label: string }[]>([]);
  const recognizerRef = useRef<SpeechRecognizer | null>(null);

  // Merged staple list: prop + any created this session
  const allItemTypes = [...itemTypes, ...extraItemTypes];

  useEffect(() => {
    if (!visible) {
      setScreen('record');
      setRecording(false);
      setTranscript('');
      setParsedItems([]);
      setSavedItemIds([]);
      setError(null);
      setNewStapleIndex(null);
      setNewStapleName('');
      setExtraItemTypes([]);
      if (recognizerRef.current) {
        recognizerRef.current.stop();
        recognizerRef.current = null;
      }
    }
  }, [visible]);

  const startRecording = async () => {
    setError(null);
    setTranscript('');

    if (!isSpeechSupported()) {
      setError(
        Platform.OS === 'web'
          ? 'Speech recognition is not supported in this browser. Try Chrome.'
          : 'Voice logging is not available on this device.',
      );
      return;
    }

    const recognizer = createSpeechRecognizer({
      onTranscript: setTranscript,
      onError: (msg) => {
        setError(msg);
        setRecording(false);
      },
      onEnd: () => setRecording(false),
    });

    if (!recognizer) {
      setError('Could not start voice recognition.');
      return;
    }

    recognizerRef.current = recognizer;
    setRecording(true);
    try {
      await recognizer.start();
    } catch (e: any) {
      setError(e?.message ?? 'Could not start voice recognition.');
      setRecording(false);
    }
  };

  const stopRecording = () => {
    recognizerRef.current?.stop();
    setRecording(false);
  };

  const handleParse = async () => {
    if (!transcript.trim()) { setError('Nothing recorded yet.'); return; }
    setParsing(true);
    setError(null);
    try {
      const json = await apiFetch<{ items: Omit<ParsedItem, 'itemTypeId' | 'sizeId' | 'brandId' | 'sourceId'>[] }>(
        '/api/parse-inventory',
        {
          method: 'POST',
          body: JSON.stringify({ transcript }),
        }
      );
      if (itemTypes.length === 0) {
        setError('Set up your staples first before adding inventory.');
        return;
      }
      const raw = json?.items ?? [];
      setParsedItems(raw.map((item) => {
        // Normalize size string: strip "size " prefix, lowercase for matching
        const rawSize = (item.size ?? '').replace(/^size\s+/i, '').trim();
        const sizeId = rawSize
          ? (sizes.find((s) => s.label.toLowerCase() === rawSize.toLowerCase())?.id ??
            sizes.find((s) => s.label.toLowerCase().replace(/\s/g, '') === rawSize.toLowerCase().replace(/\s/g, ''))?.id ??
            '')
          : '';

        const gender = normalizeGender((item as any).gender ?? null);

        return {
          ...item,
          gender,
          itemTypeId: bestMatchStaple(item.name, itemTypes),
          sizeId,
          brandId:
            brands.find((b) => b.label.toLowerCase() === (item.brand ?? '').toLowerCase())?.id ??
            brands.find((b) => b.label === 'Other')?.id ??
            brands[0]?.id ?? '',
          sourceId:
            sources.find((s) => s.label.toLowerCase() === (item.source ?? '').toLowerCase())?.id ??
            sources[0]?.id ?? '',
        };
      }));
      setScreen('review');
    } catch (e: any) {
      if (e instanceof ApiError && e.status === 402) {
        setError('Voice logging requires a Pro plan. Upgrade to unlock.');
      } else {
        setError(e?.message ?? 'Something went wrong');
      }
    } finally {
      setParsing(false);
    }
  };

  const updateItem = (index: number, patch: Partial<ParsedItem>) => {
    setParsedItems((prev) => prev.map((item, i) => i === index ? { ...item, ...patch } : item));
  };

  const removeItem = (index: number) => {
    setParsedItems((prev) => prev.filter((_, i) => i !== index));
  };

  const createNewStaple = async (index: number) => {
    if (!newStapleName.trim()) return;
    setCreatingStaple(true);
    setError(null);
    try {
      const data = await createStaple(newStapleName.trim());
      setExtraItemTypes((prev) => [...prev, { id: data.id, label: data.label }]);
      updateItem(index, { itemTypeId: data.id });
      setNewStapleIndex(null);
      setNewStapleName('');
    } catch (e: any) {
      setError(e.message ?? 'Failed to create staple');
    } finally {
      setCreatingStaple(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const createdIds: string[] = [];
    try {
      for (const item of parsedItems) {
        if (!item.name.trim() || !item.sizeId) {
          setError(`"${item.name || 'An item'}" is missing a size — please select one.`);
          setSaving(false);
          return;
        }

        // Resolve brand: match text or fall back to "Other"
        const brandId = item.brandId ||
          brands.find((b) => b.label.toLowerCase() === (item.brand ?? '').toLowerCase())?.id ||
          brands.find((b) => b.label === 'Other')?.id ||
          brands[0]?.id;

        // Resolve source: 'other' sentinel falls back to first source; custom label goes into notes
        const sourceId = (item.sourceId && item.sourceId !== 'other')
          ? item.sourceId
          : sources.find((s) => s.label.toLowerCase() === (item.source ?? '').toLowerCase())?.id
          ?? sources[0]?.id;

        // Resolve staple type: use selection or first available
        const itemTypeId = item.itemTypeId || itemTypes[0]?.id;

        if (!brandId || !sourceId || !itemTypeId) {
          setError('Could not resolve brand, source, or staple type. Make sure your staples are set up.');
          setSaving(false);
          return;
        }

        const created = await addItem({
          household_id: householdId,
          item_type_id: itemTypeId,
          size_id: item.sizeId,
          brand_id: brandId,
          source_id: sourceId,
          condition: item.condition,
          gender: FLAGS.GENDER ? item.gender : null,
          child_id: null,
          fit_size_id: null,
          photo_url: null,
          notes: [
            item.name,
            item.description,
            item.sourceId === 'other' && item.source ? `from: ${item.source}` : null,
            brands.find((b) => b.id === item.brandId)?.label === 'Other' && item.brand ? `brand: ${item.brand}` : null,
          ].filter(Boolean).join(' — ') || null,
        });
        createdIds.push(created.id);
      }
      onSaved();
      if (onMatchPhotos && createdIds.length > 0) {
        setSavedItemIds(createdIds);
        setScreen('saved');
      } else {
        onClose();
      }
    } catch (e: any) {
      setError(e.message ?? 'Failed to save items');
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
        <Text style={styles.title}>
          {screen === 'record'
            ? 'Voice Logging'
            : screen === 'review'
              ? `Review (${parsedItems.length} items)`
              : 'Items Saved'}
        </Text>
        {screen === 'review' ? (
          <TouchableOpacity onPress={handleSave} disabled={saving || parsedItems.length === 0}>
            {saving ? <ActivityIndicator color={Colors.forestGreen} /> : <Text style={styles.save}>Save all</Text>}
          </TouchableOpacity>
        ) : (
          <View style={{ width: 60 }} />
        )}
      </View>

      {screen === 'record' ? (
        <View style={styles.recordScreen}>
          {/* Mic button */}
          <TouchableOpacity
            style={[styles.micButton, recording && styles.micButtonActive]}
            onPress={recording ? stopRecording : startRecording}
            disabled={parsing}
          >
            <Ionicons
              name={recording ? 'stop' : 'mic'}
              size={42}
              color={Colors.white}
            />
          </TouchableOpacity>
          <Text style={styles.micHint}>
            {recording ? 'Listening… tap to stop' : 'Tap to start talking'}
          </Text>
          <Text style={styles.micSubhint}>
            Say item name, brand, size, and where you got it
          </Text>

          {/* Live transcript */}
          {transcript ? (
            <View style={styles.transcriptBox}>
              <Text style={styles.transcriptLabel}>Transcript</Text>
              <Text style={styles.transcriptText}>{transcript}</Text>
            </View>
          ) : null}

          {error && <Text style={styles.errorText}>{error}</Text>}

          {/* Parse button */}
          {transcript && !recording ? (
            <TouchableOpacity
              style={[styles.parseButton, parsing && styles.parseButtonDisabled]}
              onPress={handleParse}
              disabled={parsing}
            >
              {parsing ? (
                <ActivityIndicator color={Colors.white} />
              ) : (
                <Text style={styles.parseButtonText}>Parse with AI →</Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      ) : screen === 'review' ? (
        <ScrollView style={styles.reviewScreen} contentContainerStyle={styles.reviewContent}>
          <Text style={styles.reviewHint}>
            Review what AI found. Edit anything that's wrong, then tap Save all.
          </Text>

          {parsedItems.some((item) => !item.sizeId) && (
            <View style={styles.missingBanner}>
              <Text style={styles.missingBannerText}>
                Some items are missing a size — select a highlighted size before saving.
              </Text>
            </View>
          )}

          {error && <Text style={styles.errorText}>{error}</Text>}

          {parsedItems.map((item, index) => (
            <View key={index} style={[styles.itemCard, !item.sizeId && styles.itemCardMissing]}>
              <View style={styles.itemCardHeader}>
                <Text style={styles.itemIndex}>Item {index + 1}</Text>
                <TouchableOpacity onPress={() => removeItem(index)}>
                  <Text style={styles.removeText}>Remove</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Staple type</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                {allItemTypes.map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.conditionPill, { marginRight: 4 }, item.itemTypeId === t.id && styles.conditionPillActive]}
                    onPress={() => { updateItem(index, { itemTypeId: t.id }); setNewStapleIndex(null); }}
                  >
                    <Text style={[styles.conditionPillText, item.itemTypeId === t.id && styles.conditionPillTextActive]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.conditionPill, { marginRight: 4 }, newStapleIndex === index && styles.conditionPillActive]}
                  onPress={() => { setNewStapleIndex(index); setNewStapleName(''); }}
                >
                  <Text style={[styles.conditionPillText, newStapleIndex === index && styles.conditionPillTextActive]}>+ New staple</Text>
                </TouchableOpacity>
              </ScrollView>
              {newStapleIndex === index && (
                <View style={styles.newStapleRow}>
                  <TextInput
                    style={[styles.fieldInput, { flex: 1 }]}
                    value={newStapleName}
                    onChangeText={setNewStapleName}
                    placeholder="Staple name (e.g. Rain Jacket)"
                    placeholderTextColor={Colors.muted}
                    autoFocus
                  />
                  <TouchableOpacity
                    style={[styles.createStapleButton, (!newStapleName.trim() || creatingStaple) && styles.parseButtonDisabled]}
                    onPress={() => createNewStaple(index)}
                    disabled={!newStapleName.trim() || creatingStaple}
                  >
                    {creatingStaple ? (
                      <ActivityIndicator color={Colors.white} size="small" />
                    ) : (
                      <Text style={styles.createStapleButtonText}>Create</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              <Text style={styles.fieldLabel}>Name / notes</Text>
              <TextInput
                style={styles.fieldInput}
                value={item.name}
                onChangeText={(v) => updateItem(index, { name: v })}
                placeholderTextColor={Colors.muted}
              />

              <Text style={styles.fieldLabel}>Description</Text>
              <TextInput
                style={styles.fieldInput}
                value={item.description ?? ''}
                onChangeText={(v) => updateItem(index, { description: v || null })}
                placeholder="e.g. white with leopard print"
                placeholderTextColor={Colors.muted}
              />

              <View style={styles.fieldLabelRow}>
                <Text style={[styles.fieldLabel, !item.sizeId && styles.fieldLabelMissing]}>Size *</Text>
                {!item.sizeId && (
                  <View style={styles.missingPill}>
                    <Text style={styles.missingPillText}>Missing — pick a size</Text>
                  </View>
                )}
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={[styles.pillScroll, !item.sizeId && styles.pillScrollMissing]}
                contentContainerStyle={styles.pillScrollContent}
              >
                {sizes.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.conditionPill, { marginRight: 4 }, item.sizeId === s.id && styles.conditionPillActive]}
                    onPress={() => updateItem(index, { sizeId: s.id })}
                  >
                    <Text style={[styles.conditionPillText, item.sizeId === s.id && styles.conditionPillTextActive]}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <Text style={styles.fieldLabel}>Brand</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                {[...brands.filter((b) => b.label !== 'Other'), ...brands.filter((b) => b.label === 'Other')].map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.conditionPill, { marginRight: 4 }, item.brandId === b.id && styles.conditionPillActive]}
                    onPress={() => updateItem(index, { brandId: b.id, brand: b.label === 'Other' ? (item.brand ?? '') : b.label })}
                  >
                    <Text style={[styles.conditionPillText, item.brandId === b.id && styles.conditionPillTextActive]}>{b.label === 'Other' ? 'Other…' : b.label}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              {brands.find((b) => b.id === item.brandId)?.label === 'Other' && (
                <TextInput
                  style={[styles.fieldInput, { marginTop: 6 }]}
                  value={item.brand ?? ''}
                  onChangeText={(v) => updateItem(index, { brand: v })}
                  placeholder="Type brand name"
                  placeholderTextColor={Colors.muted}
                  autoFocus
                />
              )}

              <Text style={styles.fieldLabel}>Source</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                {sources.map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    style={[styles.conditionPill, { marginRight: 4 }, item.sourceId === s.id && styles.conditionPillActive]}
                    onPress={() => updateItem(index, { sourceId: s.id, source: s.label })}
                  >
                    <Text style={[styles.conditionPillText, item.sourceId === s.id && styles.conditionPillTextActive]}>{s.label}</Text>
                  </TouchableOpacity>
                ))}
                <TouchableOpacity
                  style={[styles.conditionPill, { marginRight: 4 }, item.sourceId === 'other' && styles.conditionPillActive]}
                  onPress={() => updateItem(index, { sourceId: 'other', source: '' })}
                >
                  <Text style={[styles.conditionPillText, item.sourceId === 'other' && styles.conditionPillTextActive]}>Other…</Text>
                </TouchableOpacity>
              </ScrollView>
              {item.sourceId === 'other' && (
                <TextInput
                  style={[styles.fieldInput, { marginTop: 6 }]}
                  value={item.source ?? ''}
                  onChangeText={(v) => updateItem(index, { source: v })}
                  placeholder="Type source"
                  placeholderTextColor={Colors.muted}
                  autoFocus
                />
              )}

              <View style={styles.fieldRow}>
                <View style={styles.fieldHalf}>
                  <Text style={styles.fieldLabel}>Condition</Text>
                  <View style={styles.conditionPills}>
                    {(['new', 'like_new', 'good', 'fair', 'poor'] as Condition[]).map((c) => (
                      <TouchableOpacity
                        key={c}
                        style={[styles.conditionPill, item.condition === c && styles.conditionPillActive]}
                        onPress={() => updateItem(index, { condition: c })}
                      >
                        <Text style={[styles.conditionPillText, item.condition === c && styles.conditionPillTextActive]}>
                          {c === 'like_new' ? 'like new' : c}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              {FLAGS.GENDER && (
                <>
                  <Text style={styles.fieldLabel}>Gender</Text>
                  <View style={styles.conditionPills}>
                    {([null, 'girls', 'boys', 'unisex'] as (Gender | null)[]).map((g) => (
                      <TouchableOpacity
                        key={g ?? 'any'}
                        style={[styles.conditionPill, item.gender === g && styles.conditionPillActive]}
                        onPress={() => updateItem(index, { gender: g })}
                      >
                        <Text style={[styles.conditionPillText, item.gender === g && styles.conditionPillTextActive]}>
                          {g === null ? 'Any' : g.charAt(0).toUpperCase() + g.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}
            </View>
          ))}

          <TouchableOpacity style={styles.backButton} onPress={() => setScreen('record')}>
            <Text style={styles.backButtonText}>← Re-record</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        <View style={styles.savedScreen}>
          <View style={styles.savedIconCircle}>
            <Text style={styles.savedIcon}>✓</Text>
          </View>
          <Text style={styles.savedTitle}>
            Saved {savedItemIds.length} {savedItemIds.length === 1 ? 'item' : 'items'}!
          </Text>
          <Text style={styles.savedSubtitle}>
            Want to upload photos now and let AI match each one to the items you just logged?
          </Text>
          <TouchableOpacity
            style={styles.parseButton}
            onPress={() => onMatchPhotos?.(savedItemIds)}
          >
            <View style={styles.parseButtonRow}>
              <Ionicons name="images-outline" size={18} color={Colors.white} />
              <Text style={styles.parseButtonText}>Add & Match Photos</Text>
            </View>
          </TouchableOpacity>
          <TouchableOpacity style={styles.doneLaterButton} onPress={onClose}>
            <Text style={styles.doneLaterText}>Done for now</Text>
          </TouchableOpacity>
        </View>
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
  cancel: { fontSize: FontSize.md, color: Colors.muted },
  save: { fontSize: FontSize.md, color: Colors.forestGreen, fontWeight: '700' },

  // Record screen
  recordScreen: {
    flex: 1,
    backgroundColor: Colors.cream,
    alignItems: 'center',
    paddingTop: 60,
    paddingHorizontal: Spacing.xl,
  },
  micButton: {
    width: 100,
    height: 100,
    borderRadius: 50,
    backgroundColor: Colors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  micButtonActive: {
    backgroundColor: Colors.danger,
  },
  micIcon: { fontSize: 40 },
  micHint: { fontSize: FontSize.md, fontWeight: '600', color: Colors.charcoal, textAlign: 'center' },
  micSubhint: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center', marginTop: Spacing.xs, marginBottom: Spacing.xl },
  transcriptBox: {
    width: '100%',
    backgroundColor: Colors.white,
    borderRadius: Radius.md,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.lg,
  },
  transcriptLabel: { fontSize: FontSize.xs, fontWeight: '700', color: Colors.muted, textTransform: 'uppercase', marginBottom: Spacing.xs },
  transcriptText: { fontSize: FontSize.sm, color: Colors.charcoal, lineHeight: 20 },
  parseButton: {
    backgroundColor: Colors.forestGreen,
    borderRadius: Radius.md,
    paddingVertical: 14,
    paddingHorizontal: Spacing.xl,
    width: '100%',
    alignItems: 'center',
  },
  parseButtonDisabled: { opacity: 0.6 },
  parseButtonRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  parseButtonText: { color: Colors.white, fontSize: FontSize.md, fontWeight: '700' },

  // Review screen
  reviewScreen: { flex: 1, backgroundColor: Colors.cream },
  reviewContent: { padding: Spacing.lg, paddingBottom: 60, gap: Spacing.md },
  reviewHint: { fontSize: FontSize.sm, color: Colors.muted, lineHeight: 20 },
  itemCard: {
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: Spacing.xs,
  },
  itemCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.xs },
  itemIndex: { fontSize: FontSize.sm, fontWeight: '700', color: Colors.charcoal },
  removeText: { fontSize: FontSize.sm, color: Colors.danger, fontWeight: '600' },
  fieldLabel: { fontSize: FontSize.xs, fontWeight: '600', color: Colors.muted, marginTop: Spacing.xs },
  fieldInput: {
    backgroundColor: Colors.cream,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.sm,
    color: Colors.charcoal,
    marginTop: 2,
  },
  fieldRow: { flexDirection: 'row', gap: Spacing.sm },
  fieldHalf: { flex: 1 },
  pillScroll: { marginTop: 4, marginBottom: 4, minHeight: 34 },
  pillScrollContent: { flexDirection: 'row', alignItems: 'center' },
  conditionPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  conditionPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.cream,
  },
  conditionPillActive: { backgroundColor: Colors.forestGreen, borderColor: Colors.forestGreen },
  conditionPillText: { fontSize: 10, color: Colors.charcoal },
  conditionPillTextActive: { color: Colors.white, fontWeight: '600' },
  backButton: { alignItems: 'center', paddingVertical: Spacing.md },
  backButtonText: { fontSize: FontSize.sm, color: Colors.forestGreen, fontWeight: '600' },

  newStapleRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: 6, alignItems: 'center' },
  createStapleButton: {
    backgroundColor: Colors.forestGreen,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  createStapleButtonText: { color: Colors.white, fontWeight: '700', fontSize: FontSize.sm },

  errorText: { fontSize: FontSize.sm, color: Colors.danger, textAlign: 'center', marginTop: Spacing.md },
  missingBanner: {
    backgroundColor: Colors.danger + '14',
    borderWidth: 1,
    borderColor: Colors.danger + '55',
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  missingBannerText: { fontSize: FontSize.sm, color: Colors.danger, fontWeight: '600' },
  itemCardMissing: { borderColor: Colors.danger, borderWidth: 1.5 },
  fieldLabelRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs, marginTop: Spacing.xs },
  fieldLabelMissing: { color: Colors.danger, marginTop: 0 },
  missingPill: {
    backgroundColor: Colors.danger + '18',
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  missingPillText: { fontSize: 10, fontWeight: '700', color: Colors.danger },
  pillScrollMissing: {
    backgroundColor: Colors.danger + '0A',
    borderRadius: Radius.sm,
    paddingVertical: 4,
    paddingHorizontal: 4,
  },
  savedScreen: {
    flex: 1,
    backgroundColor: Colors.cream,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
    gap: Spacing.md,
  },
  savedIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.forestGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.xs,
  },
  savedIcon: { fontSize: 36, color: Colors.white, fontWeight: '700' },
  savedTitle: { fontSize: FontSize.xl, fontWeight: '700', color: Colors.charcoal, textAlign: 'center' },
  savedSubtitle: { fontSize: FontSize.sm, color: Colors.muted, textAlign: 'center', lineHeight: 20, marginBottom: Spacing.sm },
  doneLaterButton: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg },
  doneLaterText: { fontSize: FontSize.md, color: Colors.muted, fontWeight: '600' },
});
