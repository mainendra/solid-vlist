import { createEffect, createSignal, For, onSettled, Show } from "solid-js";
import { Portal } from "@solidjs/web";
import { getKey, KEYS } from "../libs/keyCodes";
import { createVirtualList } from "../libs/virtualList";
import { redBg, showAll } from "../store";
import { interruptAndSpeak, speakDebounced } from "../libs/tts";

interface SwimlaneParams {
    index: number;
    focused: boolean;
}

export default function Swimlane(params: SwimlaneParams) {
    // oxlint-disable-next-line no-unassigned-vars
    let parentRef: HTMLDivElement | undefined;
    const [parentSize, setParentSize] = createSignal(0);
    const [expanded, setExpanded] = createSignal(false);
    const [holdMessage, setHoldMessage] = createSignal('');
    const { list, listSizePixel, startPosition, isFocused, focusedIndex } = createVirtualList({
        focused: () => params.focused,
        parentSize,
        sizeOfItem: () => 150,
        overscan: 5,
        paddingStart: 50,
        paddingEnd: 50,
        // Navigation is locked while the big image is open.
        isNext: (event: KeyboardEvent) => !expanded() && getKey(event) === KEYS.RIGHT,
        isPrevious: (event: KeyboardEvent) => !expanded() && getKey(event) === KEYS.LEFT,
        onKeyDown: (event: KeyboardEvent) => {
            // Enter is handled on release (onKeyTap) so a hold doesn't open the image.
            if (getKey(event) === KEYS.SELECT) return true;
            return expanded(); // swallow every other key while the big image is open
        },
        onKeyTap: (event: KeyboardEvent) => {
            if (getKey(event) !== KEYS.SELECT) return false;
            setExpanded((open) => !open);
            return true;
        },
        onLongPress: (event: KeyboardEvent) => {
            if (getKey(event) !== KEYS.SELECT) return false;
            setHoldMessage('Press and hold Enter');
            return true;
        },
        onLongPressEnd: (event: KeyboardEvent) => {
            if (getKey(event) === KEYS.SELECT) setHoldMessage('Released Enter');
        },
        startIndex: 0,
        circular: true,
        fixedFocus: false,
        totalItems: 1000,
    });

    // Hide the hold message shortly after Enter is released.
    createEffect(
        () => holdMessage(),
        (message) => {
            if (message === 'Released Enter') {
                const timer = setTimeout(() => setHoldMessage(''), 1500);
                return () => clearTimeout(timer);
            }
        }
    );

    // Read out the focused item whenever focus lands on or moves within this row.
    createEffect(
        () => params.focused ? `Row ${params.index + 1}, item ${focusedIndex() + 1}` : undefined,
        (text) => {
            if (text !== undefined) speakDebounced([text]);
        }
    );

    // Announce the big image opening and closing.
    createEffect(
        () => expanded(),
        (open, wasOpen) => {
            if (open) interruptAndSpeak(['Image expanded. Press Enter to close']);
            else if (wasOpen) interruptAndSpeak(['Image closed']);
        }
    );

    // Close the big image if this row loses focus.
    createEffect(
        () => params.focused,
        (focused) => {
            if (!focused) {
                setExpanded(false);
                setHoldMessage('');
            }
        }
    );

    const getIsFocused = (index: number) => params.focused && isFocused(index);

    onSettled(() => { setParentSize(parentRef?.offsetWidth ?? 0); });

    return (
        <div ref={parentRef} class="h-37.5 mx-20 overflow-hidden">
            <div style={{ width: `${listSizePixel()}px`, transform: `translate3d(${-startPosition()}px, 0, 0)` }} class="relative flex transition-all">
                <For each={list()}>
                    {
                        (item) =>
                        <div class={["w-37.5 h-37.5 flex justify-center items-center transition-all absolute", {'scale-125': getIsFocused(item.index)}]} style={{ left: `${item.start}px` }}>
                            <span class={["absolute rounded-sm p-2", {'invisible': (!getIsFocused(item.index) && showAll() === false), 'bg-white': redBg() === false, 'bg-red-300': redBg() === true}]}>{params.index + 1} / {item.index + 1}</span>
                            <img src={`https://picsum.photos/seed/${params.index}${item.index}/100`} alt={`r${item.start}c${item.index}`} class={["w-25 h-25 bg-gray-500", {'border-solid border-2 border-red-500': getIsFocused(item.index)}]} />
                        </div>
                    }
                </For>
            </div>
            {/* Portal: the row's translate3d would otherwise trap `position: fixed`. */}
            <Show when={params.focused && (expanded() || holdMessage() !== '')}>
                <Portal>
                    <div class="fixed inset-0 z-20 flex flex-col justify-center items-center gap-4 bg-black/70">
                        <Show when={expanded()}>
                            <img src={`https://picsum.photos/seed/${params.index}${focusedIndex()}/800`} alt={`r${params.index}c${focusedIndex()}`} class="max-h-[70vh] max-w-[80vw] border-4 border-white bg-gray-500" />
                            <span class="text-white">Press Enter to close</span>
                        </Show>
                        <Show when={holdMessage() !== ''}>
                            <span class="rounded-sm bg-white px-4 py-2 font-bold">{holdMessage()}</span>
                        </Show>
                    </div>
                </Portal>
            </Show>
        </div>
    );
}
