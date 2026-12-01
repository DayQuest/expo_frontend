import { Platform, Share } from 'react-native';

/**
 * Copy text to clipboard on Web or fall back to native Share sheet.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }

  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body?.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body?.removeChild(textarea);
      if (copied) return true;
    } catch {
      return false;
    }
  }

  try {
    await Share.share({ message: text });
    return true;
  } catch {
    return false;
  }
}
