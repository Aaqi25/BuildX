import { describe, expect, it, vi } from 'vitest';
import {
  appendTranscript,
  createSpeechController,
  formatSpeechError,
  isSpeechRecognitionSupported,
  SPEECH_UNSUPPORTED_NOTE,
  type SpeechRecognitionConstructor,
  type SpeechRecognitionLike,
  type SpeechWindowLike,
} from '../src/voice/speech';

describe('voice/speech', () => {
  it('feature-detects SpeechRecognition and webkitSpeechRecognition without blocking', () => {
    expect(isSpeechRecognitionSupported(null)).toBe(false);
    expect(isSpeechRecognitionSupported({})).toBe(false);

    class FakeSpeechRecognition implements SpeechRecognitionLike {
      lang = 'en-US';
      continuous = false;
      interimResults = false;
      onresult = null;
      onerror = null;
      onend = null;
      start = vi.fn();
      stop = vi.fn();
    }

    expect(
      isSpeechRecognitionSupported({
        SpeechRecognition: FakeSpeechRecognition,
      }),
    ).toBe(true);

    expect(
      isSpeechRecognitionSupported({
        webkitSpeechRecognition: FakeSpeechRecognition,
      }),
    ).toBe(true);
  });

  it('handles unsupported browsers gracefully without throwing', () => {
    const onTranscript = vi.fn();
    const controller = createSpeechController({
      windowObj: {},
      onTranscript,
    });

    expect(controller.isSupported()).toBe(false);
    expect(controller.getState()).toBe('unsupported');
    expect(controller.getUnsupportedNote()).toBe(SPEECH_UNSUPPORTED_NOTE);
    expect(controller.start()).toBe(false);
    expect(() => controller.stop()).not.toThrow();
    expect(() => controller.abort()).not.toThrow();
    expect(() => controller.dispose()).not.toThrow();
    expect(onTranscript).not.toHaveBeenCalled();
  });

  it('starts, appends transcripts cleanly, and stops via webkitSpeechRecognition', () => {
    const instance: SpeechRecognitionLike = {
      lang: 'en-US',
      continuous: false,
      interimResults: false,
      onresult: null,
      onerror: null,
      onend: null,
      start: vi.fn(),
      stop: vi.fn(() => {
        instance.onend?.();
      }),
    };

    const FakeRecognition = vi.fn(function FakeRecognitionCtor() {
      return instance;
    }) as unknown as SpeechRecognitionConstructor;

    const windowObj: SpeechWindowLike = {
      webkitSpeechRecognition: FakeRecognition,
    };

    let text = 'Build a modern website';
    const states: string[] = [];

    const controller = createSpeechController({
      windowObj,
      onTranscript: (chunk, isFinal) => {
        if (isFinal) {
          text = appendTranscript(text, chunk);
        }
      },
      onStateChange: (state) => {
        states.push(state);
      },
    });

    expect(controller.isSupported()).toBe(true);
    expect(controller.getUnsupportedNote()).toBeNull();
    expect(controller.start()).toBe(true);
    expect(controller.getState()).toBe('listening');

    instance.onresult?.({
      resultIndex: 0,
      results: {
        length: 1,
        0: {
          isFinal: true,
          length: 1,
          0: { transcript: 'quickly by Friday' },
        },
      },
    });

    expect(text).toBe('Build a modern website quickly by Friday');

    controller.stop();
    expect(controller.getState()).toBe('idle');
    expect(states).toEqual(['listening', 'idle']);
  });

  it('maps speech recognition error codes into clear user guidance', () => {
    expect(formatSpeechError('not-allowed')).toContain('Microphone access was blocked');
    expect(formatSpeechError('network')).toContain('Google Chrome or Microsoft Edge');
    expect(formatSpeechError('audio-capture')).toContain('No working microphone');
  });

  it('preserves error state when start() triggers onerror synchronously', () => {
    const instance: SpeechRecognitionLike = {
      lang: 'en-US',
      continuous: false,
      interimResults: false,
      onresult: null,
      onerror: null,
      onend: null,
      start: vi.fn(() => {
        instance.onerror?.({ error: 'network' });
      }),
      stop: vi.fn(),
    };

    const FakeRecognition = vi.fn(() => instance) as unknown as SpeechRecognitionConstructor;
    const errors: string[] = [];
    const controller = createSpeechController({
      windowObj: { webkitSpeechRecognition: FakeRecognition },
      onTranscript: vi.fn(),
      onError: (msg) => errors.push(msg),
    });

    expect(controller.start()).toBe(true);
    expect(controller.getState()).toBe('error');
    expect(errors[0]).toContain('Google Chrome or Microsoft Edge');
  });
});
