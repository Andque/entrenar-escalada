// @vitest-environment happy-dom
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import {
  useModalBackHandler,
  isPopupPersistenceEnabled,
  getActiveModalStack,
  resetActiveModalStack
} from '../src/hooks/useModalBackHandler';

function TestModalComponent({
  isOpen,
  onClose,
  id,
  ignorePersistence
}: {
  isOpen: boolean;
  onClose: () => void;
  id: string;
  ignorePersistence?: boolean;
}) {
  useModalBackHandler(isOpen, onClose, { id, ignorePersistence });
  return <div data-testid={id}>{isOpen ? 'open' : 'closed'}</div>;
}

describe('useModalBackHandler and popupPersistence integration', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    localStorage.clear();
    resetActiveModalStack();
    vi.restoreAllMocks();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    resetActiveModalStack();
  });

  it('defaults to popupPersistence enabled when not explicitly disabled in localStorage', () => {
    expect(isPopupPersistenceEnabled()).toBe(true);
  });

  it('detects when popupPersistence is disabled in localStorage', () => {
    localStorage.setItem('popupPersistence', 'false');
    expect(isPopupPersistenceEnabled()).toBe(false);

    localStorage.setItem('popupPersistence', 'true');
    expect(isPopupPersistenceEnabled()).toBe(true);
  });

  it('registers modal in stack and intercepts back button when popupPersistence is enabled', async () => {
    localStorage.setItem('popupPersistence', 'true');
    const onClose = vi.fn();

    await act(async () => {
      root.render(<TestModalComponent isOpen={true} onClose={onClose} id="test-modal-active" />);
    });

    expect(getActiveModalStack().some(m => m.id === 'test-modal-active')).toBe(true);

    // Simulate hardware back button event
    const event = new CustomEvent('appBackButton', { cancelable: true });
    const defaultPrevented = !window.dispatchEvent(event);

    expect(defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('does NOT register in stack or intercept back button when popupPersistence is disabled', async () => {
    localStorage.setItem('popupPersistence', 'false');
    const onClose = vi.fn();

    await act(async () => {
      root.render(<TestModalComponent isOpen={true} onClose={onClose} id="test-modal-inactive" />);
    });

    // Stack should remain empty since popup persistence is disabled
    expect(getActiveModalStack().some(m => m.id === 'test-modal-inactive')).toBe(false);

    // Simulate hardware back button event
    const event = new CustomEvent('appBackButton', { cancelable: true });
    const defaultPrevented = !window.dispatchEvent(event);

    // Should NOT be prevented, allowing default navigation!
    expect(defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('reacts dynamically to popup_persistence_changed event when setting is toggled', async () => {
    localStorage.setItem('popupPersistence', 'true');
    const onClose = vi.fn();

    await act(async () => {
      root.render(<TestModalComponent isOpen={true} onClose={onClose} id="dynamic-toggle-modal" />);
    });

    expect(getActiveModalStack().some(m => m.id === 'dynamic-toggle-modal')).toBe(true);

    // User disables popup persistence in Settings
    await act(async () => {
      localStorage.setItem('popupPersistence', 'false');
      window.dispatchEvent(new Event('popup_persistence_changed'));
    });

    // Should now be removed from active interception stack
    expect(getActiveModalStack().some(m => m.id === 'dynamic-toggle-modal')).toBe(false);

    // Hardware back should no longer be intercepted
    const event = new CustomEvent('appBackButton', { cancelable: true });
    const defaultPrevented = !window.dispatchEvent(event);
    expect(defaultPrevented).toBe(false);
    expect(onClose).not.toHaveBeenCalled();

    // User re-enables popup persistence in Settings
    await act(async () => {
      localStorage.setItem('popupPersistence', 'true');
      window.dispatchEvent(new Event('popup_persistence_changed'));
    });

    expect(getActiveModalStack().some(m => m.id === 'dynamic-toggle-modal')).toBe(true);
  });

  it('allows critical modals to bypass popupPersistence when ignorePersistence is true', async () => {
    localStorage.setItem('popupPersistence', 'false');
    const onClose = vi.fn();

    await act(async () => {
      root.render(
        <TestModalComponent
          isOpen={true}
          onClose={onClose}
          id="critical-confirm-modal"
          ignorePersistence={true}
        />
      );
    });

    // Should be registered because ignorePersistence is true
    expect(getActiveModalStack().some(m => m.id === 'critical-confirm-modal')).toBe(true);

    const event = new CustomEvent('appBackButton', { cancelable: true });
    const defaultPrevented = !window.dispatchEvent(event);
    expect(defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closing a nested top modal programmatically does NOT close the lower modal on popstate', async () => {
    localStorage.setItem('popupPersistence', 'true');
    const onCloseBottom = vi.fn();
    const onCloseTop = vi.fn();
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await act(async () => {
      root.render(
        <>
          <TestModalComponent isOpen={true} onClose={onCloseBottom} id="bottom-modal" />
          <TestModalComponent isOpen={true} onClose={onCloseTop} id="top-modal" />
        </>
      );
    });

    expect(getActiveModalStack().map(m => m.id)).toEqual(['bottom-modal', 'top-modal']);

    // Programmatically close only the top modal (like clicking its X button)
    await act(async () => {
      root.render(
        <>
          <TestModalComponent isOpen={true} onClose={onCloseBottom} id="bottom-modal" />
          <TestModalComponent isOpen={false} onClose={onCloseTop} id="top-modal" />
        </>
      );
    });

    expect(backSpy).toHaveBeenCalledTimes(1);
    expect(onCloseBottom).not.toHaveBeenCalled();
    expect(getActiveModalStack().map(m => m.id)).toEqual(['bottom-modal']);

    // Real user swipe-back / browser popstate should now close the bottom modal
    await act(async () => {
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    expect(onCloseBottom).toHaveBeenCalledTimes(1);
    expect(getActiveModalStack()).toHaveLength(0);
  });

  it('preserves existing history.state and cleans up history even if replaceState removes modalBackOpen', async () => {
    localStorage.setItem('popupPersistence', 'true');
    const onClose = vi.fn();
    window.history.replaceState({ idx: 2, key: 'rr-key' }, '', '/dashboard');
    const backSpy = vi.spyOn(window.history, 'back').mockImplementation(() => {});

    await act(async () => {
      root.render(<TestModalComponent isOpen={true} onClose={onClose} id="replace-state-modal" />);
    });

    expect(window.history.state).toMatchObject({ idx: 2, key: 'rr-key', modalBackOpen: true, modalId: 'replace-state-modal' });

    // Simulate React Router calling replaceState with same idx/pathname, wiping modalBackOpen
    window.history.replaceState({ idx: 2, key: 'rr-key-2' }, '', '/dashboard?date=2026-10-10');

    await act(async () => {
      root.render(<TestModalComponent isOpen={false} onClose={onClose} id="replace-state-modal" />);
    });

    expect(backSpy).toHaveBeenCalledTimes(1);
  });
});
