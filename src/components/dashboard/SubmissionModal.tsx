import { useState, type ComponentProps } from "react";
import { Modal } from "../common/Modal";
import { ConfirmDialog } from "./ConfirmDialog";
import { RegisterDraftContext } from "./registerDraftStore";

/** The submission dialog: keeps open record edits across steps, and asks before
 *  closing would lose one. */
export function SubmissionModal({
  onClose,
  children,
  alsoOpen = [],
  ...props
}: ComponentProps<typeof Modal> & {
  /** Registers whose open record the submission holds itself. */
  alsoOpen?: string[];
}) {
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const [confirming, setConfirming] = useState(false);
  const openRegisters = [...alsoOpen, ...Object.keys(drafts)];

  function requestClose() {
    if (openRegisters.length > 0) {
      setConfirming(true);
      return;
    }
    onClose();
  }

  return (
    <RegisterDraftContext.Provider value={{ drafts, setDrafts }}>
      <Modal {...props} onClose={requestClose}>
        {children}
      </Modal>
      <ConfirmDialog
        open={confirming}
        title="Unsaved record"
        message={`A record is still open for editing (${openRegisters.join(", ")}). Keep editing to Save it, or discard the changes and close.`}
        onClose={() => setConfirming(false)}
        actions={[
          { label: "Keep editing", onClick: () => setConfirming(false) },
          {
            label: "Discard and close",
            tone: "danger",
            onClick: () => {
              setDrafts({});
              onClose();
            },
          },
        ]}
      />
    </RegisterDraftContext.Provider>
  );
}
