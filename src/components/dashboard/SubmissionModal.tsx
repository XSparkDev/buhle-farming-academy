import { useRef, useState, type ComponentProps } from "react";
import { Modal } from "../common/Modal";
import { useToast } from "../common/ToastContext";
import { ConfirmDialog } from "./ConfirmDialog";
import { RegisterDraftContext } from "./registerDraftStore";
import { PreviewPinContext } from "./sectionChromeContext";
import { newPreviewSession, PreviewSessionContext } from "./previewSession";
import type { RegisterEditHandle } from "./useRegisterEditor";

export interface OpenRecord {
  label: string;
  /** Read only inside event handlers. */
  handle: () => RegisterEditHandle | null;
}

/** The submission dialog: keeps open record edits across steps, and asks what
 *  to do with one before closing. Saved records are never at risk here. */
export function SubmissionModal({
  onClose,
  children,
  alsoOpen = [],
  ...props
}: Omit<ComponentProps<typeof Modal>, "lockBackdrop"> & {
  /** Open records whose edit state the submission holds itself. */
  alsoOpen?: OpenRecord[];
}) {
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<string, unknown>>({});
  const handles = useRef(new Map<string, RegisterEditHandle>());
  const [confirming, setConfirming] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [previewSession] = useState(newPreviewSession);
  const keys = Object.keys(drafts);
  const openLabels = [...alsoOpen.map((entry) => entry.label), ...keys];

  function requestClose() {
    if (openLabels.length > 0) {
      setConfirming(true);
      return;
    }
    onClose();
  }

  function openHandles(): RegisterEditHandle[] {
    return [...alsoOpen.map((entry) => entry.handle()), ...keys.map((key) => handles.current.get(key))].filter(
      (handle): handle is RegisterEditHandle => Boolean(handle)
    );
  }

  return (
    <RegisterDraftContext.Provider value={{ drafts, setDrafts, handles }}>
      <Modal {...props} onClose={requestClose} lockBackdrop={openLabels.length > 0}>
        <PreviewPinContext.Provider value={{ pinned, setPinned }}>
          <PreviewSessionContext.Provider value={previewSession}>{children}</PreviewSessionContext.Provider>
        </PreviewPinContext.Provider>
      </Modal>
      <ConfirmDialog
        open={confirming}
        title="A record is still open"
        message={`${openLabels.join(", ")}: save the open record before closing, discard your changes to it, or carry on editing.`}
        onClose={() => setConfirming(false)}
        actions={[
          { label: "Cancel", tone: "quiet", onClick: () => {} },
          {
            label: "Discard",
            tone: "danger",
            onClick: () => {
              openHandles().forEach((handle) => handle.discard());
              setDrafts({});
              onClose();
            },
          },
          {
            label: "Save",
            onClick: () => {
              // Every open record is tried, and the window stays if any fails.
              const results = openHandles().map((handle) => handle.save());
              if (results.every(Boolean)) onClose();
              else toast.error("A record could not be saved. Open it to see what is missing.");
            },
          },
        ]}
      />
    </RegisterDraftContext.Provider>
  );
}
