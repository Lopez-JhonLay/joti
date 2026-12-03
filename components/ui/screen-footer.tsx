import {
  createContext,
  useContext,
  useLayoutEffect,
  type ReactNode,
} from 'react';

export const ScreenFooterContext = createContext<
  ((footer: ReactNode) => void) | null
>(null);

/** Keep form-owned actions outside the scrolling fields, inside the keyboard-safe frame. */
export function ScreenFooter({ children }: { children: ReactNode }) {
  const setFooter = useContext(ScreenFooterContext);
  useLayoutEffect(() => {
    if (!setFooter) return;
    setFooter(children);
    return () => setFooter(null);
  }, [children, setFooter]);
  return setFooter ? null : children;
}
