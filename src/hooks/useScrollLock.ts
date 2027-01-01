import {useEffect} from 'react';

let activeScrollLocks = 0;
let savedOverflow = '';
let savedPaddingRight = '';

/**
 * Reference-counted body scroll lock that prevents:
 * 1. Desktop Windows 15-17px horizontal scrollbar jump (CLS) when opening drawers/modals
 * 2. Nested modal race conditions (e.g. AdminPanelDrawer -> SetupModal)
 * 3. iOS background scroll bleed
 */
export function useScrollLock(locked: boolean): void {
  useEffect(() => {
    if (!locked || typeof document === 'undefined' || typeof window === 'undefined') {
      return;
    }

    if (activeScrollLocks === 0) {
      savedOverflow = document.body.style.overflow;
      savedPaddingRight = document.body.style.paddingRight;
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      document.body.style.overflow = 'hidden';
      if (scrollbarWidth > 0) {
        document.body.style.paddingRight = `${scrollbarWidth}px`;
      }
    }
    activeScrollLocks += 1;

    return () => {
      activeScrollLocks = Math.max(0, activeScrollLocks - 1);
      if (activeScrollLocks === 0) {
        document.body.style.overflow = savedOverflow;
        document.body.style.paddingRight = savedPaddingRight;
      }
    };
  }, [locked]);
}
