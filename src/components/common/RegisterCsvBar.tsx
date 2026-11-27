import { useState } from "react";
import { downloadCsv } from "../../data/csv";
import { exportCsv, templateCsv, type CsvRegisterSpec } from "../../data/csvRegister";
import { Modal } from "./Modal";
import { CsvImportWizard } from "./CsvImportWizard";
import { useToast } from "./ToastContext";

const buttonClass =
  "rounded-full border border-ink/15 px-3 py-1 text-[11px] font-semibold text-ink hover:bg-ink/5";

/**
 * The three register-level CSV actions. Export and template are always offered;
 * import is offered only where the register accepts it. The buttons live in the
 * register header, next to the title, rather than in a separate screen.
 */
export function RegisterCsvBar<T>({
  spec,
  records,
  onImport,
}: {
  spec: CsvRegisterSpec<T>;
  records: T[];
  /** When omitted the bar is read-only: export and template only. */
  onImport?: (records: T[], mode: "replace" | "append") => void;
}) {
  const [open, setOpen] = useState(false);
  const toast = useToast();

  return (
    <div className="flex flex-wrap gap-1.5">
      {onImport && (
        <button type="button" onClick={() => setOpen(true)} className={buttonClass}>
          Import CSV
        </button>
      )}
      <button
        type="button"
        onClick={() => downloadCsv(`${spec.id}-template.csv`, templateCsv(spec))}
        className={buttonClass}
      >
        Download template
      </button>
      <button
        type="button"
        onClick={() => {
          downloadCsv(`${spec.id}-export.csv`, exportCsv(spec, records));
          toast.success(`${spec.label} exported`);
        }}
        className={buttonClass}
      >
        Export CSV
      </button>

      {onImport && (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          title={`${spec.label} - CSV import`}
          subtitle="Map the columns, check the preview, then choose replace or append."
          size="lg"
        >
          <CsvImportWizard
            spec={spec}
            existingCount={records.length}
            existing={records}
            onCancel={() => setOpen(false)}
            onCommit={(imported, mode) => {
              onImport(imported, mode);
              setOpen(false);
              toast.success(`${imported.length} row(s) imported into ${spec.label}`);
            }}
          />
        </Modal>
      )}
    </div>
  );
}
