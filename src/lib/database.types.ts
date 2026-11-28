// Generated from the Supabase project (vyfxolqtmqvgkpxyxzuj) schema. Regenerate after schema changes.
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Required extends keyof Row> = {
  Row: Row;
  Insert: Pick<Row, Required> & Partial<Omit<Row, Required>>;
  Update: Partial<Row>;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      finance_entries: Table<
        { id: string; period: string; type: string; category: string; budget_amount: number; actual_amount: number },
        "id" | "period" | "type" | "category" | "budget_amount" | "actual_amount"
      >;
      hr_attendance: Table<
        { id: string; period: string; scheduled_days: number; absent_days: number; notes: string | null },
        "id" | "period" | "scheduled_days" | "absent_days"
      >;
      hr_config: Table<
        { id: number; hr_team_headcount: number; sla_target_hours: number; underrepresented_group_basis: string },
        "hr_team_headcount" | "sla_target_hours" | "underrepresented_group_basis"
      >;
      hr_employees: Table<
        {
          id: string; name: string; status: string; start_date: string; exit_date: string | null;
          exit_reason: string | null; gender: string | null; age_group: string | null;
        },
        "id" | "name" | "status" | "start_date"
      >;
      hr_records: Table<{ store: string; id: string; data: Json }, "store" | "id" | "data">;
      department_kpi_entries: Table<
        {
          id: string; kpi_id: string; department: string; period: string; value: number;
          notes: string | null; updated_at: string; updated_by: string | null;
        },
        "kpi_id" | "department" | "period" | "value"
      >;
      kpi_snapshots: Table<
        { kpi_id: string; kpi: Json; updated_at: string; updated_by: string | null },
        "kpi_id" | "kpi"
      >;
      corrective_actions: Table<
        {
          id: string;
          risk_id: string;
          department_role: string;
          description: string;
          owner: string;
          due_date: string;
          status: string;
          created_date: string;
          updated_at: string;
          updated_by: string | null;
        },
        "id" | "risk_id" | "department_role" | "description" | "owner" | "due_date" | "status"
      >;
      corrective_action_history: Table<
        { id: number; action_id: string; from_status: string | null; to_status: string; changed_by: string | null; changed_at: string },
        "action_id" | "to_status"
      >;
      kpi_thresholds: Table<
        {
          kpi_id: string;
          target: number;
          green_threshold: number;
          amber_threshold: number;
          updated_at: string;
          updated_by: string | null;
        },
        "kpi_id" | "target" | "green_threshold" | "amber_threshold"
      >;
      profiles: Table<
        { id: string; name: string; email: string; role: string | null; departments: string[]; department: string | null; must_change_password: boolean; created_at: string },
        "id"
      >;
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
