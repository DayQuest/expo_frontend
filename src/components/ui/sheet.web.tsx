import { useEffect } from 'react';
import { createPortal } from 'react-dom';

import { SheetPanel, type SheetProps } from '@/components/ui/sheet-panel';
import { WEB_OVERLAY_ROOT_ID } from '@/components/ui/web-desktop-frame';

export type { SheetProps };

/**
 * Web: react-native-web's <Modal> portals to document.body and spans the whole
 * browser window. Portal into the overlay layer inside WebDesktopFrame instead,
 * so sheets stay inside the 460px app column.
 */
export function Sheet({ visible, onClose, dismissible = true, ...rest }: SheetProps) {
  // Sheets open after the frame has mounted, so the overlay layer is in the DOM;
  // fall back to <body> just in case (e.g. a sheet visible on the very first render).
  const host =
    visible && typeof document !== 'undefined'
      ? (document.getElementById(WEB_OVERLAY_ROOT_ID) ?? document.body)
      : null;

  useEffect(() => {
    if (!visible || !dismissible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible, dismissible, onClose]);

  if (!visible || !host) return null;

  return createPortal(
    <SheetPanel onClose={onClose} dismissible={dismissible} {...rest} />,
    host,
  );
}
