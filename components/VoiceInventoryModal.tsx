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
import { supabase } from '../lib/supabase';
import { addItem } from '../services/inventory';
import { Colors, Spacing, FontSize, Radius } from '../constants/theme';
import { Condition } from '../types';

interface ParsedItem {
  name: string;
  brand: string | null;
  size: string | null;
  source: string | null;
  condition: Condition;
  description: string | null;
  itemTypeId: string;
  sizeId: string;
  brandId: string;
  sourceId: string;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
  householdId: string;
  // lookup data
  brands: { id: string; label: string }[];
  sources: { id: string; label: string }[];
  itemTypes: { id: string; label: string }[];
  sizes: { id: string; label: string }[];
}

type Screen = 'record' | 'review';

// Keyword → staple category hints for auto-detect
const STAPLE_KEYWORDS: Record<string, string[]> = {
  outerwear: ['jacket', 'coat', 'snowsuit', 'snow suit', 'puffer', 'rain', 'anorak', 'windbreaker', 'vest', 'parka'],
  layers:    ['fleece', 'zip', 'sherpa', 'hoodie', 'sweatshirt', 'pullover'],
  tops:      ['shirt', 'tee', 'top', 'blouse', 'long sleeve', 'short sleeve', 'onesie', 'bodysuit'],
  bottoms:   ['pants', 'leggings', 'jeans', 'shorts', 'skirt', 'joggers', 'bib'],
  swim:      ['swimsuit', 'swim', 'bathing', 'boardshort', 'rashguard'],
  footwear:  ['shoes', 'boots', 'sandals', 'sneakers', 'slippers', 'crocs', 'clogs', 'kicks'],
};

function bestMatchStaple(name: string, itemTypes: { id: string; label: string }[]): string {
  if (!itemTypes.length) return '';
  const lower = name.toLowerCase();

  // Score each staple: keyword hits + word overlap
  let best = itemTypes[0];
  let bestScore = 0;

  for (const staple of itemTypes) {
    let score = 0;
    const stapleWords = staple.label.toLowerCase().split(/\s+/);
    const nameWords = lower.split(/\s+/);

    // Word overlap
    for (const w of nameWords) {
      if (stapleWords.includes(w)) score += 2;
    }

    // Category keyword hints
    for (const [, keywords] of Object.entries(STAPLE_KEYWORDS)) {
      const categoryMatch = itemTypes.find((t) =>
        keywords.some((kw) => t.label.toLowerCase().includes(kw))
      );
      if (categoryMatch?.id === staple.id) {
        if (keywords.some((kw) => lower.includes(kw))) score += 3;
      }
    }

    if (score > bestScore) { bestScore = score; best = staple; }
  }
  return best.id;
}

export default function VoiceInventoryModal({
  visible, onClose, onSaved, householdId,
  brands, sources, itemTypes, sizes,
}: Props) {
  const [screen, setScreen] = useState<Screen>('record');
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedItems, setParsedItems] = useState<ParsedItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newStapleIndex, setNewStapleIndex] = useState<number | null>(null);
  const [newStapleName, setNewStapleName] = useState('');
  const [creatingStaple, setCreatingStaple] = useState(false);
  // Staples created inline during this session (not yet in itemTypes prop)
  const [extraItemTypes, setExtraItemTypes] = useState<{ id: string; label: string }[]>([]);
  const recognitionRef = useRef<any>(null);

  // Merged staple list: prop + any created this session
  const allItemTypes = [...itemTypes, ...extraItemTypes];

  useEffect(() => {
    if (!visible) {
      setScreen('record');
      setRecording(false);
      setTranscript('');
      setParsedItems([]);
      setError(null);
      setNewStapleIndex(null);
      setNewStapleName('');
      setExtraItemTypes([]);
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    }
  }, [visible]);

  const startRecording = () => {
    setError(null);
    setTranscript('');
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('Speech recognition is not supported in this browser. Try Chrome.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';
    recognitionRef.current = recognition;

    recognition.onresult = (event: any) => {
      let full = '';
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript + ' ';
      }
      setTranscript(full.trim());
    };
    recognition.onerror = (event: any) => {
      setError(`Mic error: ${event.error}`);
      setRecording(false);
    };
    recognition.onend = () => setRecording(false);

    recognition.start();
    setRecording(true);
  };

  const stopRecording = () => {
    recognitionRef.current?.stop();
    setRecording(false);
  };

  const handleParse = async () => {
    if (!transcript.trim()) { setError('Nothing recorded yet.'); return; }
    setParsing(true);
    setError(null);
    try {
      const { data: json, error: fnError } = await supabase.functions.invoke('parse-inventory', {
        body: { transcript },
      });
      if (fnError) {
        const msg = (fnError as any)?.message ?? '';
        if (msg.includes('402') || (fnError as any)?.status === 402) {
          setError('Voice logging requires a Pro plan. Upgrade to unlock.');
        } else {
          setError(msg || 'Failed to parse transcript');
        }
        return;
      }
      if (itemTypes.length === 0) {
        setError('Set up your staples first before adding inventory.');
        return;
      }
      const raw: Omit<ParsedItem, 'itemTypeId' | 'sizeId' | 'brandId' | 'sourceId'>[] = json?.items ?? [];
      setParsedItems(raw.map((item) => {
        // Normalize Claude's size string: strip "size " prefix, lowercase for matching
        const rawSize = (item.size ?? '').replace(/^size\s+/i, '').trim();
        const sizeId =
          sizes.find((s) => s.label.toLowerCase() === rawSize.toLowerCase())?.id ??
          sizes.find((s) => s.label.toLowerCase().replace(/\s/g, '') === rawSize.toLowerCase().replace(/\s/g, ''))?.id ??
          sizes[0]?.id ?? '';

        return {
          ...item,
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
      setError(e.message ?? 'Something went wrong');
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
      const { data, error: dbError } = await supabase
        .from('item_type')
        .insert({ label: newStapleName.trim(), household_id: householdId })
        .select('id, label')
        .single();
      if (dbError) throw dbError;
      setExtraItemTypes((prev) => [...prev, data]);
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

        await addItem({
          household_id: householdId,
          item_type_id: itemTypeId,
          size_id: item.sizeId,
          brand_id: brandId,
          source_id: sourceId,
          condition: item.condition,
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
      }
      onSaved();
      onClose();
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
          {screen === 'record' ? 'Voice Logging' : `Review (${parsedItems.length} items)`}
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
            <Text style={styles.micIcon}>{recording ? '⏹' : '🎙'}</Text>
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
                <Text style={styles.parseButtonText}>Parse with Claude →</Text>
              )}
            </TouchableOpacity>
          ) : null}
        </View>
      ) : (
        <ScrollView style={styles.reviewScreen} contentContainerStyle={styles.reviewContent}>
          <Text style={styles.reviewHint}>
            Review what Claude found. Edit anything that's wrong, then tap Save all.
          </Text>

          {error && <Text style={styles.errorText}>{error}</Text>}

          {parsedItems.map((item, index) => (
            <View key={index} style={styles.itemCard}>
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

              <Text style={styles.fieldLabel}>Size *</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.pillScroll}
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
            </View>
          ))}

          <TouchableOpacity style={styles.backButton} onPress={() => setScreen('record')}>
            <Text style={styles.backButtonText}>← Re-record</Text>
          </TouchableOpacity>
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
});
