import { useEffect, useRef, useState, type RefObject } from 'react';
import { Capacitor } from '@capacitor/core';
import { triggerPopupOpen, triggerPopupClose } from '../utils/haptics';
import { useScrollLock } from './useScrollLock';

interface ModalStackEntry {
  id: string;
  onClose: () => void;
  pushedHistory: boolean;
  pushedPathname?: string;
  pushedIdx?: number | null;
  ignorePersistence?: boolean;
}

// Global stack of active modals across the application to ensure strict LIFO back behavior
const activeModalStack: ModalStackEntry[] = [];
let isGlobalListenerInitialized = false;
let ignoringNextPopstateCount = 0;

function shouldPopModalHistoryEntry(entry: ModalStackEntry): boolean {
  if (!entry.pushedHistory) return false;
  const currentState = window.history.state;
  if (currentState?.modalBackOpen && currentState?.modalId === entry.id) {
    return true;
  }
  // If another caller (e.g. React Router searchParams replaceState) overwrote history.state
  // on the same route entry without pushing a new route, we still need to pop our entry.
  if (
    !currentState?.modalBackOpen &&
    entry.pushedPathname !== undefined &&
    window.location.pathname === entry.pushedPathname
  ) {
    const currentIdx = typeof currentState?.idx === 'number' ? currentState.idx : null;
    if (entry.pushedIdx === null || entry.pushedIdx === undefined || currentIdx === entry.pushedIdx) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether popup persistence / back handling is globally enabled in user settings.
 * Defaults to true if not explicitly set to 'false'.
 */
export function isPopupPersistenceEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  return localStorage.getItem('popupPersistence') !== 'false';
}

/**
 * Exported for automated testing purposes
 */
export function getActiveModalStack(): ModalStackEntry[] {
  return [...activeModalStack];
}

/**
 * Exported for automated test cleanup
 */
export function resetActiveModalStack(): void {
  activeModalStack.length = 0;
  ignoringNextPopstateCount = 0;
}

function initGlobalListeners() {
  if (isGlobalListenerInitialized) return;
  isGlobalListenerInitialized = true;

  // 1. Hardware back button (Capacitor on Android / native gestures)
  window.addEventListener('appBackButton', (e: Event) => {
    if (activeModalStack.length > 0) {
      e.preventDefault();
      const top = activeModalStack.pop();
      if (top) {
        // If we pushed state to history, pop it so history stays clean without triggering cascading popstate
        if (shouldPopModalHistoryEntry(top)) {
          ignoringNextPopstateCount += 1;
          window.history.back();
        }
        triggerPopupClose();
        top.onClose();
      }
    }
  });

  // 2. Mobile swipe-back gesture and browser back button (popstate)
  window.addEventListener('popstate', () => {
    if (ignoringNextPopstateCount > 0) {
      ignoringNextPopstateCount -= 1;
      return;
    }
    if (activeModalStack.length > 0) {
      const top = activeModalStack.pop();
      if (top) {
        // History was already popped by the browser back/swipe gesture
        triggerPopupClose();
        top.onClose();
      }
    }
  });
}

export interface ModalBackHandlerOptions {
  id?: string;
  // Set to true if the modal's history is already handled elsewhere (rare)
  skipHistoryPush?: boolean;
  // If true, handles back button even if popupPersistence is false (e.g. for critical confirmation modals)
  ignorePersistence?: boolean;
  // If false, does not lock document scrolling (useful for full-page sub-views like TypeStats)
  lockScroll?: boolean;
  dialogRef?: RefObject<HTMLElement | null>;
}

/**
 * Universal hook for modals and popups.
 * Respects user's 'popupPersistence' setting from Preferences.
 *
 * When enabled (default):
 * - Mobile swipe-back gesture or hardware back button closes the modal first.
 * - History stack is safely maintained.
 *
 * When disabled ('false' in settings):
 * - Modals do NOT push history states.
 * - Hardware back and swipe-back navigate normally instead of being intercepted.
 *
 * @param isOpen Whether the modal is currently open
 * @param onClose Callback to close the modal
 * @param options Optional configuration
 */
export function useModalBackHandler(
  isOpen: boolean,
  onClose: () => void,
  options: ModalBackHandlerOptions = {}
) {
  // Lock body & background scroll and touch bleed whenever any modal is active (default true)
  useScrollLock(isOpen && options.lockScroll !== false);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const dialogRef = options.dialogRef;
  useEffect(() => {
    if (!isOpen || !dialogRef?.current) return;
    const dialog = dialogRef.current;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.focus({ preventScroll: true });

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !dialog.contains(document.activeElement)) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
      }
      if (event.key !== 'Tab') return;
      const focusable = (Array.from(dialog.querySelectorAll<HTMLElement>(
        'a[href], button, input, select, textarea, summary, [tabindex]'
      )) as HTMLElement[]).filter(element => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
      } else if (event.shiftKey && (active === first || active === dialog)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    dialog.addEventListener('keydown', onKeyDown);
    return () => {
      dialog.removeEventListener('keydown', onKeyDown);
      if (opener?.isConnected && (document.activeElement === document.body || dialog.contains(document.activeElement))) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [isOpen, dialogRef]);

  const idRef = useRef(options.id || `modal-${Math.random().toString(36).substring(2, 9)}`);
  const pushedRef = useRef(false);
  const wasOpenRef = useRef(false);

  // Trigger gentle tactile pulse whenever the modal opens
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      triggerPopupOpen();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  // Track the popupPersistence setting reactively
  const [persistenceEnabled, setPersistenceEnabled] = useState(isPopupPersistenceEnabled);

  useEffect(() => {
    initGlobalListeners();

    const handlePersistenceChange = () => {
      setPersistenceEnabled(isPopupPersistenceEnabled());
    };

    window.addEventListener('popup_persistence_changed', handlePersistenceChange);
    window.addEventListener('storage', handlePersistenceChange);
    return () => {
      window.removeEventListener('popup_persistence_changed', handlePersistenceChange);
      window.removeEventListener('storage', handlePersistenceChange);
    };
  }, []);

  const shouldHandle = isOpen && (persistenceEnabled || !!options.ignorePersistence);

  useEffect(() => {
    const id = idRef.current;

    if (shouldHandle) {
      // Avoid pushing multiple times if already registered
      const alreadyInStack = activeModalStack.some(m => m.id === id);
      if (!alreadyInStack) {
        let didPush = false;
        let pushedPathname: string | undefined;
        let pushedIdx: number | null = null;
        // On non-native platforms (web / PWA / mobile browser), push a history state so the
        // edge swipe-back gesture triggers 'popstate' instead of leaving the page.
        if (!Capacitor.isNativePlatform() && !options.skipHistoryPush) {
          const existingState =
            window.history.state && typeof window.history.state === 'object'
              ? window.history.state
              : {};
          pushedPathname = window.location.pathname;
          pushedIdx = typeof (existingState as any).idx === 'number' ? (existingState as any).idx : null;
          window.history.pushState({ ...existingState, modalBackOpen: true, modalId: id }, '');
          didPush = true;
          pushedRef.current = true;
        }

        activeModalStack.push({
          id,
          onClose: () => onCloseRef.current(),
          pushedHistory: didPush,
          pushedPathname,
          pushedIdx,
          ignorePersistence: options.ignorePersistence
        });
      }

      return () => {
        // Modal is closing or component is unmounting
        const index = activeModalStack.findIndex(m => m.id === id);
        if (index !== -1) {
          const [removed] = activeModalStack.splice(index, 1);
          if (removed && removed.pushedHistory && pushedRef.current) {
            pushedRef.current = false;
            // Clean up history entry if closed programmatically without firing another modal close
            if (shouldPopModalHistoryEntry(removed)) {
              ignoringNextPopstateCount += 1;
              window.history.back();
            }
          }
        }
      };
    } else {
      // When shouldHandle becomes false (either modal closed or setting turned off)
      const index = activeModalStack.findIndex(m => m.id === id);
      if (index !== -1) {
        const [removed] = activeModalStack.splice(index, 1);
        if (removed && removed.pushedHistory && pushedRef.current) {
          pushedRef.current = false;
          if (shouldPopModalHistoryEntry(removed)) {
            ignoringNextPopstateCount += 1;
            window.history.back();
          }
        }
      }
    }
  }, [shouldHandle, options.skipHistoryPush]);
}

