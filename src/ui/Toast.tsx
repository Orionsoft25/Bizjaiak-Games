import { useEffect } from "react";

type Props = {
  message: string | null;
  onClear: () => void;
  durationMs?: number;
};

export default function Toast({ message, onClear, durationMs = 1600 }: Props) {
  useEffect(() => {
    if (!message) return;
    const t = window.setTimeout(onClear, durationMs);
    return () => window.clearTimeout(t);
  }, [message, onClear, durationMs]);

  if (!message) return null;

  return (
    <div
      style={{
        position: "fixed",
        left: "50%",
        bottom: 16,
        transform: "translateX(-50%)",
        zIndex: 9999,
        padding: "12px 14px",
        borderRadius: 16,
        background: "rgba(17,28,51,0.92)",
        border: "1px solid rgba(244,63,94,0.45)",
        color: "white",
        fontWeight: 900,
        maxWidth: 520,
        width: "calc(100% - 28px)",
        textAlign: "center",
      }}
    >
      {message}
    </div>
  );
}