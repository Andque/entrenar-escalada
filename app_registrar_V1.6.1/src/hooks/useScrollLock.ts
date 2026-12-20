import { useEffect } from 'react';

// Use a global counter to support multiple modals opening/closing at the same time
let lockCount = 0;
let originalBodyOverflow = '';
let originalHtmlOverflow = '';
let originalBodyOverscroll = '';
let originalHtmlOverscroll = '';

const preventTouchMove = (e: TouchEvent) => {
  const target = e.target as HTMLElement | null;
  if (!target) return;
  // Allow scrolling within containers marked as scrollable inside the modal
  const scrollable = target.closest('.overflow-y-auto, .overflow-auto, [data-scrollable="true"]');
  if (!scrollable) {
    if (e.cancelable) {
      e.preventDefault();
    }
  }
};

const preventWheel = (e: WheelEvent) => {
  const target = e.target as HTMLElement | null;
  if (!target) return;
  const scrollable = target.closest('.overflow-y-auto, .overflow-auto, [data-scrollable="true"]');
  if (!scrollable) {
    if (e.cancelable) {
      e.preventDefault();
    }
  }
};

export function useScrollLock(isLocked: boolean) {
  useEffect(() => {
    if (!isLocked) return;

    lockCount++;
    if (lockCount === 1) {
      originalBodyOverflow = document.body.style.overflow;
      originalHtmlOverflow = document.documentElement.style.overflow;
      originalBodyOverscroll = document.body.style.overscrollBehavior;
      originalHtmlOverscroll = document.documentElement.style.overscrollBehavior;

      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overscrollBehavior = 'none';
      document.documentElement.style.overscrollBehavior = 'none';
      document.body.classList.add('modal-backdrop-open');
      document.documentElement.classList.add('modal-backdrop-open');

      document.addEventListener('touchmove', preventTouchMove, { passive: false });
      document.addEventListener('wheel', preventWheel, { passive: false });
    }

    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = originalBodyOverflow;
        document.documentElement.style.overflow = originalHtmlOverflow;
        document.body.style.overscrollBehavior = originalBodyOverscroll;
        document.documentElement.style.overscrollBehavior = originalHtmlOverscroll;
        document.body.classList.remove('modal-backdrop-open');
        document.documentElement.classList.remove('modal-backdrop-open');

        document.removeEventListener('touchmove', preventTouchMove);
        document.removeEventListener('wheel', preventWheel);
      }
    };
  }, [isLocked]);
}
