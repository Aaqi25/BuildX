export type SpeechState = 'idle' | 'listening' | 'unsupported' | 'error';

export const SPEECH_UNSUPPORTED_NOTE =
  'Voice input is not supported in this browser (available in Chrome and Edge). You can also press Win + H on Windows to dictate into the box.';

export function formatSpeechError(errorCode: string, fallbackMessage?: string): string {
  switch (errorCode) {
    case 'not-allowed':
      return 'Microphone access was blocked. Allow microphone permission in Chrome or Edge, or use Win + H dictation.';
    case 'service-not-allowed':
    case 'network':
      return 'Live browser speech service is unavailable in this window. Open this URL in Google Chrome or Microsoft Edge, or press Win + H on Windows to dictate.';
    case 'audio-capture':
      return 'No working microphone was detected.';
    case 'no-speech':
      return 'No speech was detected. Check your microphone and try speaking again.';
    default:
      return fallbackMessage || errorCode || 'Voice recognition error.';
  }
}

export interface SpeechRecognitionAlternativeLike {
  readonly transcript: string;
}

export interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  readonly [index: number]: SpeechRecognitionAlternativeLike | undefined;
}

export interface SpeechRecognitionResultListLike {
  readonly length: number;
  readonly [index: number]: SpeechRecognitionResultLike | undefined;
}

export interface SpeechRecognitionEventLike {
  readonly resultIndex?: number;
  readonly results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

export interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort?(): void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export interface SpeechWindowLike {
  SpeechRecognition?: SpeechRecognitionConstructor;
  webkitSpeechRecognition?: SpeechRecognitionConstructor;
}

export interface SpeechControllerOptions {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
  onTranscript: (transcript: string, isFinal: boolean) => void;
  onStateChange?: (state: SpeechState) => void;
  onError?: (errorMessage: string) => void;
  windowObj?: SpeechWindowLike | null;
}

export interface SpeechController {
  isSupported(): boolean;
  getState(): SpeechState;
  getUnsupportedNote(): string | null;
  start(): boolean;
  stop(): void;
  abort(): void;
  dispose(): void;
}

function resolveWindow(explicit?: SpeechWindowLike | null): SpeechWindowLike | null {
  if (explicit !== undefined) {
    return explicit;
  }
  if (typeof window === 'undefined') {
    return null;
  }
  return window as unknown as SpeechWindowLike;
}

export function getSpeechRecognitionConstructor(
  windowObj?: SpeechWindowLike | null,
): SpeechRecognitionConstructor | null {
  const win = resolveWindow(windowObj);
  if (!win) {
    return null;
  }
  const ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

export function isSpeechRecognitionSupported(windowObj?: SpeechWindowLike | null): boolean {
  return getSpeechRecognitionConstructor(windowObj) !== null;
}

/**
 * Cleanly appends recognized transcript text onto existing input text.
 */
export function appendTranscript(existingText: string, transcript: string): string {
  const cleaned = transcript.trim();
  if (cleaned.length === 0) {
    return existingText;
  }
  if (existingText.length === 0) {
    return cleaned;
  }
  const needsSpace = !/\s$/.test(existingText);
  return needsSpace ? `${existingText} ${cleaned}` : `${existingText}${cleaned}`;
}

export function createSpeechController(options: SpeechControllerOptions): SpeechController {
  const ctor = getSpeechRecognitionConstructor(options.windowObj);
  let state: SpeechState = ctor ? 'idle' : 'unsupported';
  let recognition: SpeechRecognitionLike | null = null;

  function setState(nextState: SpeechState): void {
    state = nextState;
    options.onStateChange?.(nextState);
  }

  function clearRecognitionHandlers(instance: SpeechRecognitionLike): void {
    instance.onresult = null;
    instance.onerror = null;
    instance.onend = null;
  }

  function start(): boolean {
    if (!ctor) {
      setState('unsupported');
      return false;
    }

    if (state === 'listening') {
      return true;
    }

    try {
      const instance = new ctor();
      instance.lang = options.lang ?? 'en-US';
      instance.continuous = options.continuous ?? true;
      instance.interimResults = options.interimResults ?? false;

      instance.onresult = (event: SpeechRecognitionEventLike) => {
        const startIndex = typeof event.resultIndex === 'number' ? event.resultIndex : 0;
        let finalChunk = '';
        let interimChunk = '';

        for (let i = startIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const alternative = result?.[0];
          const text = alternative?.transcript ?? '';
          if (!text) {
            continue;
          }
          if (result?.isFinal) {
            finalChunk = appendTranscript(finalChunk, text);
          } else {
            interimChunk = appendTranscript(interimChunk, text);
          }
        }

        if (finalChunk.length > 0) {
          options.onTranscript(finalChunk, true);
        } else if (options.interimResults && interimChunk.length > 0) {
          options.onTranscript(interimChunk, false);
        }
      };

      instance.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const message = formatSpeechError(event.error, event.message);
        setState('error');
        options.onError?.(message);
      };

      instance.onend = () => {
        if (recognition === instance) {
          clearRecognitionHandlers(instance);
          recognition = null;
        }
        if (state === 'listening') {
          setState('idle');
        }
      };

      recognition = instance;
      setState('listening');
      instance.start();
      return true;
    } catch (error) {
      recognition = null;
      setState('error');
      const message = error instanceof Error ? error.message : 'Unable to start voice recognition.';
      options.onError?.(message);
      return false;
    }
  }

  function stop(): void {
    if (!recognition) {
      if (ctor && state === 'listening') {
        setState('idle');
      }
      return;
    }

    try {
      recognition.stop();
    } catch {
      // Ignore stop errors from already-stopped instances.
    } finally {
      if (state === 'listening') {
        setState('idle');
      }
    }
  }

  function abort(): void {
    if (!recognition) {
      return;
    }
    try {
      if (typeof recognition.abort === 'function') {
        recognition.abort();
      } else {
        recognition.stop();
      }
    } catch {
      // Ignore abort errors.
    } finally {
      clearRecognitionHandlers(recognition);
      recognition = null;
      if (ctor) {
        setState('idle');
      }
    }
  }

  function dispose(): void {
    abort();
  }

  return {
    isSupported: () => ctor !== null,
    getState: () => state,
    getUnsupportedNote: () => (ctor === null ? SPEECH_UNSUPPORTED_NOTE : null),
    start,
    stop,
    abort,
    dispose,
  };
}
