import { useEffect } from 'react';

// Module-level ref counter for open modals to handle stacking modals cleanly
let activeModalsCount = 0;

export const useModalScrollLock = (isOpen: boolean = true) => {
  useEffect(() => {
    if (!isOpen) return;

    activeModalsCount++;
    if (activeModalsCount === 1) {
      document.body.style.overflow = 'hidden';
      document.documentElement.style.overflow = 'hidden';
      document.body.classList.add('overflow-hidden');
      document.documentElement.classList.add('overflow-hidden');
      const main = document.querySelector('main');
      if (main) main.classList.add('overflow-hidden');
    }

    return () => {
      activeModalsCount = Math.max(0, activeModalsCount - 1);
      if (activeModalsCount === 0) {
        document.body.style.overflow = '';
        document.documentElement.style.overflow = '';
        document.body.classList.remove('overflow-hidden');
        document.documentElement.classList.remove('overflow-hidden');
        const main = document.querySelector('main');
        if (main) main.classList.remove('overflow-hidden');
      }
    };
  }, [isOpen]);
};
