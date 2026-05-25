import { Platform } from 'react-native';

export interface SpeechCallbacks {
  onTranscript: (text: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}

export interface SpeechRecognizer {
  start: () => Promise<void>;
  stop: () => void;
}

export function isSpeechSupported(): boolean {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') return false;
    return Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  }
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

// Pure helper: turn an array of recognition result alternatives into a single
// joined transcript string. Exported for unit testing.
export function joinResults(results: Array<{ transcript?: string | null }>): string {
  return results
    .map((r) => (r?.transcript ?? '').trim())
    .filter(Boolean)
    .join(' ');
}

export function createSpeechRecognizer(callbacks: SpeechCallbacks): SpeechRecognizer | null {
  if (Platform.OS === 'web') return createWebRecognizer(callbacks);
  if (Platform.OS === 'ios' || Platform.OS === 'android') return createNativeRecognizer(callbacks);
  return null;
}

function createWebRecognizer(callbacks: SpeechCallbacks): SpeechRecognizer | null {
  const SR = typeof window !== 'undefined'
    ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    : null;
  if (!SR) return null;

  const recognition = new SR();
  recognition.continuous = true;
  recognition.interimResults = true;
  recognition.lang = 'en-US';

  recognition.onresult = (event: any) => {
    const alts: Array<{ transcript: string }> = [];
    for (let i = 0; i < event.results.length; i++) {
      alts.push({ transcript: event.results[i][0]?.transcript ?? '' });
    }
    callbacks.onTranscript(joinResults(alts));
  };
  recognition.onerror = (event: any) => callbacks.onError(`Mic error: ${event.error}`);
  recognition.onend = () => callbacks.onEnd();

  return {
    async start() { recognition.start(); },
    stop() { recognition.stop(); },
  };
}

function createNativeRecognizer(callbacks: SpeechCallbacks): SpeechRecognizer {
  // Lazy require so the package is not loaded on web (where it does not exist).
  const { ExpoSpeechRecognitionModule } = require('expo-speech-recognition');

  let subs: Array<{ remove: () => void }> = [];
  const cleanup = () => {
    for (const s of subs) s.remove();
    subs = [];
  };

  return {
    async start() {
      const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
      if (!perm.granted) {
        callbacks.onError('Microphone or speech recognition permission was denied.');
        callbacks.onEnd();
        return;
      }

      subs.push(
        ExpoSpeechRecognitionModule.addListener('result', (event: any) => {
          callbacks.onTranscript(joinResults(event?.results ?? []));
        }),
      );
      subs.push(
        ExpoSpeechRecognitionModule.addListener('error', (event: any) => {
          callbacks.onError(`Mic error: ${event?.error ?? 'unknown'}`);
        }),
      );
      subs.push(
        ExpoSpeechRecognitionModule.addListener('end', () => {
          cleanup();
          callbacks.onEnd();
        }),
      );

      ExpoSpeechRecognitionModule.start({
        lang: 'en-US',
        interimResults: true,
        continuous: true,
      });
    },
    stop() {
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        cleanup();
        callbacks.onEnd();
      }
    },
  };
}
