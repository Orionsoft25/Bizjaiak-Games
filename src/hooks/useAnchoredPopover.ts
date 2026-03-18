import { useEffect, type RefObject } from "react";

type Options = {
  open: boolean;
  popoverRef: RefObject<HTMLElement | null>;
  onClose: () => void;

  /**
   * Si lo pasas: se usa como anchor.
   * Si NO lo pasas: se usa popoverRef.current.previousElementSibling (tu caso actual).
   */
  anchorRef?: RefObject<HTMLElement | null>;

  /** deps extra (ej: players.length) para recalcular posición */
  deps?: any[];
};

export function useAnchoredPopover({
  open,
  popoverRef,
  onClose,
  anchorRef,
  deps = [],
}: Options) {
  // Cerrar con click fuera + ESC
  useEffect(() => {
    if (!open) return;

    const onDown = (e: PointerEvent) => {
      const el = popoverRef.current;
      if (!el) return;
      if (e.target instanceof Node && el.contains(e.target)) return;
      onClose();
    };

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };

    window.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("keydown", onKey);

    return () => {
      window.removeEventListener("pointerdown", onDown, { capture: true } as any);
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose, popoverRef]);

  // Posicionamiento inteligente
  useEffect(() => {
    if (!open) return;

    const pop = popoverRef.current;
    if (!pop) return;

    const anchor =
      anchorRef?.current ??
      (pop.previousElementSibling as HTMLElement | null);

    if (!anchor) return;

    const r = anchor.getBoundingClientRect();
    const popR = pop.getBoundingClientRect();

    const margin = 10;

    let left = r.left;
    let top = r.bottom + 8;

    if (left + popR.width > window.innerWidth - margin) {
      left = r.right - popR.width;
    }

    left = Math.max(
      margin,
      Math.min(left, window.innerWidth - popR.width - margin)
    );

    if (top + popR.height > window.innerHeight - margin) {
      top = r.top - popR.height - 8;
    }

    top = Math.max(
      margin,
      Math.min(top, window.innerHeight - popR.height - margin)
    );

    pop.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`;
  }, [open, popoverRef, anchorRef, ...deps]);
}