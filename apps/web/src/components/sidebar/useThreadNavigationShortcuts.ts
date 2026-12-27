import { useAtomValue } from "@effect/atom-react";
import { useEffect } from "react";
import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { useStableCallback } from "../../hooks/useStableCallback";
import {
  resolveShortcutCommand,
  threadJumpIndexFromCommand,
  threadTraversalDirectionFromCommand,
} from "../../keybindings";
import { isModelPickerOpen } from "../../modelPickerVisibility";
import { blockConfirmationShortcut, isInsideKeybindingCapture } from "../../shortcuts/dispatcher";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { resolveAdjacentThreadId, threadShortcutContext } from "../Sidebar.logic";

export function useThreadNavigationShortcuts(input: {
  disabled?: boolean;
  panel: Parameters<typeof threadShortcutContext>[0];
  current: string | null;
  rows: () => readonly string[];
  open: (key: string) => void;
}) {
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const onWindowKeyDown = useStableCallback((event: KeyboardEvent, capture: boolean) => {
    if (
      input.disabled ||
      event.defaultPrevented ||
      event.repeat ||
      isCommandPaletteOpen() ||
      isModelPickerOpen()
    ) {
      return;
    }
    if (isInsideKeybindingCapture(event.target)) return;
    const command = resolveShortcutCommand(event, keybindings, {
      platform: navigator.platform,
      matchCommand: (candidate) =>
        capture
          ? threadTraversalDirectionFromCommand(candidate) !== null
          : threadJumpIndexFromCommand(candidate) !== null,
      readContext: () => threadShortcutContext(input.panel),
    });
    // Traversal runs before a focused editor can consume the key. Jumps wait for the
    // bubble phase, because focused widgets (the SSH host suggestions) claim them.
    const traversalDirection = capture ? threadTraversalDirectionFromCommand(command) : null;
    const jumpIndex = capture ? null : threadJumpIndexFromCommand(command ?? "");
    if (traversalDirection === null && jumpIndex === null) return;
    if (blockConfirmationShortcut(event)) return;

    const rows = input.rows();
    const key =
      traversalDirection === null
        ? rows[jumpIndex!]
        : resolveAdjacentThreadId({
            threadIds: rows,
            currentThreadId: input.current,
            direction: traversalDirection,
          });
    if (!key) return;
    event.preventDefault();
    event.stopPropagation();
    input.open(key);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to window keydown for thread navigation shortcuts using the current thread list
  useEffect(() => {
    const onCaptureKeyDown = (event: KeyboardEvent) => onWindowKeyDown(event, true);
    const onBubbleKeyDown = (event: KeyboardEvent) => onWindowKeyDown(event, false);
    window.addEventListener("keydown", onCaptureKeyDown, true);
    window.addEventListener("keydown", onBubbleKeyDown);
    return () => {
      window.removeEventListener("keydown", onCaptureKeyDown, true);
      window.removeEventListener("keydown", onBubbleKeyDown);
    };
  }, [onWindowKeyDown]);
}
