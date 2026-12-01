import { useWindowDimensions } from 'react-native';

/** Largura a partir da qual o layout de sistema web (desktop) entra em vigor. */
export const DESKTOP_BREAKPOINT = 1024;

/**
 * Detecta se a janela está no modo desktop.
 * width > 1024  -> desktop (sidebar + dashboard)
 * width <= 1024 -> mobile (bottom tabs)
 */
export function useIsDesktop(): boolean {
  const { width } = useWindowDimensions();
  return width > DESKTOP_BREAKPOINT;
}
