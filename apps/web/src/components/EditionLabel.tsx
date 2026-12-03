import { msg } from '@nb/i18n';
import { useLayoutEffect, useRef, useState } from 'react';
import { clearOf, EDITION_LABEL } from './editionLabel';

/** The controls in the top bar that the label must not cover. */
const CONTROLS = 'button, input, select, a, [role="tab"], img';

/**
 * EDITION_LABEL centred at the top of the window, in the top bar. Clicks pass through it, and it is
 * hidden whenever it would overlap one of the bar's controls (a narrow window, a wide ribbon tab).
 */
export function EditionLabel() {
  const ref = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const el = ref.current;
    const bar = el?.parentElement;
    if (!el || !bar) return;
    const check = () => {
      const others = Array.from(bar.querySelectorAll(CONTROLS), (c) => c.getBoundingClientRect());
      setFits(clearOf(el.getBoundingClientRect(), others));
    };
    check();
    const view = bar.ownerDocument.defaultView ?? window;
    const resize = new view.ResizeObserver(check);
    resize.observe(bar);
    // The ribbon's tools in the bar change with the tab and the selection.
    const changes = new view.MutationObserver(check);
    changes.observe(bar, { childList: true, subtree: true });
    return () => {
      resize.disconnect();
      changes.disconnect();
    };
  }, []);
  return (
    <span ref={ref} className={`edition-label${fits ? '' : ' hidden'}`} title={msg('A custom build of redcolumn, not the official release')} data-testid="edition-label">
      {EDITION_LABEL}
    </span>
  );
}
