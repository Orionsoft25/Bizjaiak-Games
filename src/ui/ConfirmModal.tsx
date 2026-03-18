//ui/ConfirmModal.tsx
import { UI, btnNeutral, btnDanger, btnPrimary } from "./theme";

export type ConfirmState = null | {
  title: string;
  body?: string;
  confirmText?: string;
  danger?: boolean;
  onConfirm: () => void;
};

type Props = {
  confirm: ConfirmState;
  onClose: () => void;
};

export default function ConfirmModal({ confirm, onClose }: Props) {
  if (!confirm) return null;

  return (
    <div
      onPointerDown={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        background: "rgba(0,0,0,0.55)",
        display: "grid",
        placeItems: "center",
        overflowX: "hidden",
        padding:
          "calc(env(safe-area-inset-top, 0px) + 20px) clamp(18px, 5vw, 28px) calc(env(safe-area-inset-bottom, 0px) + 20px)",
      }}
    >
      <div
        onPointerDown={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          boxSizing: "border-box",
          borderRadius: 22,
          background: UI.panelStrong,
          border: `1px solid ${UI.stroke}`,
          backdropFilter: "blur(14px)",
          boxShadow: "0 18px 55px rgba(0,0,0,0.45)",
          padding: 16,
          maxHeight: "calc(100vh - 120px)",
          overflow: "auto",
          overflowX: "hidden",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <div
              style={{
                width: 40,
                height: 40,
                borderRadius: 16,
                display: "grid",
                placeItems: "center",
                background: confirm.danger ? "rgba(244,63,94,0.12)" : "rgba(0,245,212,0.12)",
                border: `1px solid ${
                  confirm.danger ? "rgba(244,63,94,0.35)" : UI.strokeStrong
                }`,
                color: confirm.danger ? UI.danger : UI.accent,
                fontSize: 18,
                flex: "0 0 auto",
              }}
            >
              {confirm.danger ? "⚠️" : "✅"}
            </div>

            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 1000, fontSize: 16, letterSpacing: 0.2 }}>{confirm.title}</div>
              {confirm.body && (
                <div
                  style={{
                    color: UI.muted,
                    fontSize: 13,
                    marginTop: 2,
                    overflowWrap: "anywhere",
                  }}
                >
                  {confirm.body}
                </div>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            aria-label="Cerrar"
            style={{
              width: 38,
              height: 38,
              borderRadius: 14,
              display: "grid",
              placeItems: "center",
              cursor: "pointer",
              ...btnNeutral(),
            }}
          >
            ✕
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "flex-end",
            gap: 10,
            marginTop: 14,
            flexWrap: "wrap",
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: "10px 12px",
              borderRadius: 14,
              fontWeight: 900,
              cursor: "pointer",
              ...btnNeutral(),
            }}
          >
            Cancelar
          </button>

          <button
            onClick={() => confirm.onConfirm()}
            style={{
              padding: "10px 12px",
              borderRadius: 14,
              fontWeight: 900,
              cursor: "pointer",
              ...(confirm.danger ? btnDanger() : btnPrimary(UI.accent)),
            }}
          >
            {confirm.confirmText ?? "Confirmar"}
          </button>
        </div>
      </div>
    </div>
  );
}