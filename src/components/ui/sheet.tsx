import { Modal } from 'react-native';

import { SheetPanel, type SheetProps } from '@/components/ui/sheet-panel';

export type { SheetProps };

/** Bottom sheet / dialog. Native: a transparent Modal hosting the shared panel. */
export function Sheet({ visible, onClose, dismissible = true, ...rest }: SheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="none"
      onRequestClose={dismissible ? onClose : () => {}}>
      <SheetPanel onClose={onClose} dismissible={dismissible} {...rest} />
    </Modal>
  );
}
