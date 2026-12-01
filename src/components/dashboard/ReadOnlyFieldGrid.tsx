import type { ReactNode } from "react";
import { isEmpty, isWide, withoutRepeats, type RecordGroup } from "./recordLayout";

/** Shared by the view and the edit form: one column on a phone, two from sm and
 *  four from lg, with the same gap across and down. */
const COLUMNS = "grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4";

function Group({
  title,
  testId,
  highlight,
  children,
}: {
  title: string;
  testId?: string;
  highlight?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      data-testid={testId}
      className={`flex flex-col gap-3 ${
        highlight ? "my-1 rounded-2xl border border-indigo-200 bg-indigo-50 p-4" : "py-4 first:pt-0 last:pb-0"
      }`}
    >
      <h4 className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft/50">{title}</h4>
      {children}
    </section>
  );
}

const Groups = ({ children }: { children: ReactNode }) => <div className="flex flex-col divide-y divide-ink/10">{children}</div>;

/** The expanded view of a record. */
export function ReadOnlyFieldGrid({ groups }: { groups: RecordGroup[] }) {
  return (
    <Groups>
      {withoutRepeats(groups, (field) => field.view !== undefined)
        .filter((group) => group.fields.length > 0 || group.viewExtra)
        .map((group) => (
          <Group key={group.title} title={group.title} testId={group.testId} highlight={group.highlight}>
            <dl className={COLUMNS}>
              {group.fields.map((field) => (
                <div key={field.label} className={`min-h-[2.75rem] min-w-0 ${isWide(field) ? "col-span-full" : ""}`}>
                  <dt className="text-[10px] font-medium uppercase tracking-wide text-ink-soft/40">{field.label}</dt>
                  <dd className="mt-1 break-words text-xs text-ink-soft/80">{isEmpty(field.view) ? "-" : field.view}</dd>
                </div>
              ))}
            </dl>
            {group.viewExtra}
          </Group>
        ))}
    </Groups>
  );
}

/** The edit form: the same groups, order and columns as the view. */
export function EditFieldGrid({ groups }: { groups: RecordGroup[] }) {
  return (
    <Groups>
      {withoutRepeats(groups, (field) => field.edit !== undefined && field.edit !== false)
        .filter((group) => group.fields.length > 0 || group.editExtra)
        .map((group) => (
          <Group key={group.title} title={group.title} testId={group.testId} highlight={group.highlight}>
            <div className={`${COLUMNS} items-start`}>
              {group.fields.map((field) => (
                <div key={field.label} className={`min-w-0 ${isWide(field) ? "col-span-full" : ""}`}>
                  {field.edit}
                </div>
              ))}
            </div>
            {group.editExtra}
          </Group>
        ))}
    </Groups>
  );
}
