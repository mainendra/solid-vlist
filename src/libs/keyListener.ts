type KeyHandler = (event: KeyboardEvent) => boolean | void;
let handlers: { callback: KeyHandler }[] = [];
export interface HoldHandler {
    // Key held for LONG_PRESS_MS. Return true to claim the hold and stop lower handlers.
    onStart: KeyHandler;
    // Key released (or window lost focus) after the hold started. Goes to the handler that claimed the hold.
    onEnd?: (event: KeyboardEvent) => void;
    // Key pressed and released before LONG_PRESS_MS (a short press). Return true to stop lower handlers.
    onTap?: KeyHandler;
}
let longPressHandlers: HoldHandler[] = [];
let keyListenerEnabled = false;
// Taps are reported on `keyup`. Until the platform has sent at least one
// `keyup`, taps are reported on `keydown` instead so platforms without
// `keyup` still get them (those platforms can't tell a tap from a hold).
let keyUpSeen = false;

// Held keys fire repeated `keydown` events at the OS rate (often 30+/s).
// Not every platform sets `event.repeat`, so a keydown for a key that has not
// had a `keyup` yet is also treated as a repeat. Repeats are throttled; the
// first press is never delayed.
export const REPEAT_INTERVAL_MS = 120;
// If no event arrives for this long, assume a missed `keyup` and treat the next keydown as a new press.
const STALE_PRESS_MS = 1000;
// A key held this long fires the long-press handlers once.
export const LONG_PRESS_MS = 500;

interface PressState {
    last: number;       // time of the last accepted keydown
    start: number;      // time of the initial keydown
    fired: boolean;     // long press already reported
    tapped: boolean;    // tap already reported (keydown fallback)
    owner?: HoldHandler; // handler that claimed the hold
    event: KeyboardEvent; // initial keydown event
    timer: ReturnType<typeof setTimeout>;
}
const pressedKeys = new Map<string, PressState>();

function dispatch(list: { callback: KeyHandler }[], event: KeyboardEvent) {
    for (let i = list.length - 1; i >= 0; i--) {
        if (list[i] && list[i].callback(event)) {
            return;
        }
    }
}

function fireLongPress(id: string) {
    const state = pressedKeys.get(id);
    if (!state || state.fired) return;
    state.fired = true;
    for (let i = longPressHandlers.length - 1; i >= 0; i--) {
        if (longPressHandlers[i].onStart(state.event)) {
            state.owner = longPressHandlers[i];
            return;
        }
    }
}

function fireTap(event: KeyboardEvent) {
    for (let i = longPressHandlers.length - 1; i >= 0; i--) {
        if (longPressHandlers[i].onTap?.(event)) {
            return;
        }
    }
}

function clearPress(id: string, endEvent?: KeyboardEvent) {
    const state = pressedKeys.get(id);
    if (!state) return;
    clearTimeout(state.timer);
    pressedKeys.delete(id);
    if (!state.fired && !state.tapped && endEvent?.type === 'keyup') {
        fireTap(state.event);
    } else if (state.fired) {
        const event = endEvent ?? state.event;
        if (state.owner) {
            state.owner.onEnd?.(event);
        } else {
            [...longPressHandlers].forEach((h) => h.onEnd?.(event));
        }
    }
}

function keyId(event: KeyboardEvent) {
    return event.code || event.key || String((event as any).keyCode ?? '');
}

function addKeyListener() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    window.addEventListener('nativeUiBridge', onNativeEvent)
    setTimeout(() => document.body.focus(), 100);
}

function onNativeEvent(event: any) {
    const { type, data } = event.detail || {};
    if (type) {
        return window.dispatchEvent(new KeyboardEvent(type, data));
    }
}

function onKeyUp(event: KeyboardEvent) {
    keyUpSeen = true;
    clearPress(keyId(event), event);
}

function onBlur() {
    for (const id of [...pressedKeys.keys()]) clearPress(id);
}

function onKeyDown(event: KeyboardEvent) {
    const id = keyId(event);
    const now = performance.now();
    const state = pressedKeys.get(id);
    const isRepeat = event.repeat || (state !== undefined && now - state.last < STALE_PRESS_MS);

    if (isRepeat && state) {
        // Platforms without a working timer path still get long press from repeats.
        if (!state.fired && now - state.start >= LONG_PRESS_MS) {
            fireLongPress(id);
        }
        if (now - state.last < REPEAT_INTERVAL_MS) {
            event.preventDefault();
            return;
        }
        state.last = now;
    } else {
        clearPress(id);
        pressedKeys.set(id, {
            last: now,
            start: now,
            fired: false,
            tapped: !keyUpSeen,
            event,
            timer: setTimeout(() => fireLongPress(id), LONG_PRESS_MS),
        });
    }

    dispatch(handlers, event);

    if (!isRepeat && !keyUpSeen) {
        fireTap(event);
    }
}

export function subscribeKeyDown(callback: KeyHandler) {
    if (!keyListenerEnabled) {
        addKeyListener();
        keyListenerEnabled = true;
    }

    const handlerObject = { callback };
    handlers.push(handlerObject);

    return () => {
        const index = handlers.indexOf(handlerObject);
        if (index >= 0) {
            handlers.splice(index, 1);
        }
    };
}

// Subscribe to press-and-hold. A bare function is treated as `onStart`.
export function subscribeLongPress(handler: KeyHandler | HoldHandler) {
    if (!keyListenerEnabled) {
        addKeyListener();
        keyListenerEnabled = true;
    }

    const handlerObject: HoldHandler = typeof handler === 'function' ? { onStart: handler } : handler;
    longPressHandlers.push(handlerObject);

    return () => {
        const index = longPressHandlers.indexOf(handlerObject);
        if (index >= 0) {
            longPressHandlers.splice(index, 1);
        }
    };
}
