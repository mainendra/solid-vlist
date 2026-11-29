import { getKey, KEYS } from './keyCodes';

// Engine-agnostic TTS queue. Alerts (interruptAndSpeak) take priority over regular readouts.
// Plug in any backend by implementing TTSEngine and calling setTTSEngine().

export interface TTSEngine {
    /** Speak `text` and call `onDone` once when it finishes (or fails). */
    speak(text: string, onDone: () => void): void;
    /** Stop any speech in progress. `onDone` of the cancelled utterance may or may not fire. */
    cancel(): void;
}

/** Default engine, backed by the browser Web Speech API. Returns undefined when unsupported. */
export function createWebSpeechEngine(): TTSEngine | undefined {
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    if (!synth) return undefined;
    return {
        speak(text, onDone) {
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.onend = onDone;
            utterance.onerror = onDone;
            synth.speak(utterance);
        },
        cancel: () => synth.cancel(),
    };
}

const noopEngine: TTSEngine = { speak: (_text, onDone) => onDone(), cancel: () => {} };

let engine: TTSEngine = createWebSpeechEngine() ?? noopEngine;
let currentReadoutStrings: string[] = [];
let currentAlertStrings: string[] = [];
// Bumped on every stop so callbacks from cancelled utterances are ignored, whatever the engine does on cancel.
let generation = 0;
let enabled = true;
let debounceTimer: ReturnType<typeof setTimeout> | undefined;

const DEBOUNCE_MS = 150;

export function isEnabled(): boolean {
    return enabled;
}

/** Mute or unmute. Disabling stops current speech and clears the queues. */
export function setEnabled(value: boolean): void {
    enabled = value;
    if (!value) stop();
}

export function setTTSEngine(next: TTSEngine): void {
    stop();
    engine = next;
}

function reset(): void {
    currentReadoutStrings = [];
    currentAlertStrings = [];
}

function getNextReadoutString(): string | undefined {
    return currentAlertStrings.length > 0 ? currentAlertStrings[0] : currentReadoutStrings[0];
}

function removeLastReadoutString(): void {
    if (currentAlertStrings.length > 0) {
        currentAlertStrings.shift();
        return;
    }
    currentReadoutStrings.shift();
}

function speak(readoutStrings: string[]): void {
    if (!enabled) return;
    currentReadoutStrings = readoutStrings;
    if (currentAlertStrings.length === 0) {
        cancelSpeech();
        read();
    }
}

function interruptAndSpeak(readoutStrings: string[]): void {
    if (!enabled) return;
    cancelPending();
    cancelSpeech();
    currentAlertStrings = readoutStrings;
    read();
}
function appendAndSpeak(readoutStrings: string[]): void {
    if (!enabled) return;
    if (currentReadoutStrings.length === 0) {
        speak(readoutStrings);
    } else {
        currentReadoutStrings = currentReadoutStrings.concat(readoutStrings);
    }
}

/** Cancel the audio in progress only; queues are left alone. */
function cancelSpeech(): void {
    generation++;
    engine.cancel();
}

function cancelPending(): void {
    clearTimeout(debounceTimer);
    debounceTimer = undefined;
}

/** Stop speaking and drop everything queued, including a pending debounced readout. */
function stop(): void {
    cancelPending();
    cancelSpeech();
    reset();
}

/** Like speak(), but waits for `delay` ms of quiet first. Use for focus changes during fast scrolling. */
function speakDebounced(readoutStrings: string[], delay: number = DEBOUNCE_MS): void {
    cancelPending();
    debounceTimer = setTimeout(() => {
        debounceTimer = undefined;
        speak(readoutStrings);
    }, delay);
}

function read(): void {
    const next = getNextReadoutString();
    if (next === undefined) return;

    const token = generation;
    engine.speak(next, () => {
        if (token !== generation) return;
        removeLastReadoutString();
        read();
    });
}

/**
 * Toggle TTS with the T key from anywhere. Uses its own window listener, not the key-handler
 * stack, so views that swallow keys (e.g. the expanded image) can't block it.
 * Returns an unsubscribe function.
 */
export function subscribeTTSToggle(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.repeat || getKey(event) !== KEYS.T) return;
        setEnabled(!enabled);
        if (enabled) interruptAndSpeak(['Text to speech on']);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
}

export { speak, speakDebounced, appendAndSpeak, interruptAndSpeak, stop, reset };
