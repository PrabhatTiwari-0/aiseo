"use client";

import { ScanWizard } from "@/components/hud/ScanWizard";
import { Dialog } from "@/components/ui/Dialog";
import { useAiseoStore } from "@/store/useAiseoStore";

export function ScanModal() {
  const open = useAiseoStore((s) => s.scanModalOpen);
  const setOpen = useAiseoStore((s) => s.setScanModalOpen);

  return (
    <Dialog
      open={open}
      onClose={() => setOpen(false)}
      title="Run a scan"
      description="Step through site details, competitors, buyer questions, and engines — results stream live."
    >
      <ScanWizard
        mode="modal"
        onCancel={() => setOpen(false)}
        onSubmitted={() => setOpen(false)}
      />
    </Dialog>
  );
}
