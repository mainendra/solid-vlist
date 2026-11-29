import { getKey, KEYS } from "./keyCodes";
import { interruptAndSpeak, isEnabled, setEnabled } from "./tts";

/**
 * Toggle TTS with the T key from anywhere. Uses its own window listener, not the key-handler
 * stack, so views that swallow keys (e.g. the expanded image) can't block it.
 * Returns an unsubscribe function.
 */
export function subscribeTTSToggle(): () => void {
    const onKeyDown = (event: KeyboardEvent) => {
        if (event.repeat || getKey(event) !== KEYS.T) return;
        setEnabled(!isEnabled());
        if (isEnabled()) interruptAndSpeak(["Text to speech on"]);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
}
