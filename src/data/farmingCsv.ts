/**
 * CSV column definitions for the seven Farmer Support registers.
 *
 * The displayed department name is Farmer Support; the underlying department
 * key stays Commercial Farming so historical KPIs and cycles keep their ids.
 * Vocabularies come from FarmingConfig so an imported category cannot invent a
 * new enterprise or cost centre just by being typed differently.
 */
import type {
  CostRecord,
  DiseaseRecord,
  FarmingConfig,
  LivestockRecord,
  MortalityRecord,
  ProductionRecord,
  SalesRecord,
  WaterRecord,
} from "../types/farming";
import { coerceCsvRow, type CsvFieldSpec, type CsvRegisterSpec } from "./csvRegister";

const DISEASE_OUTCOMES = ["Recovered", "Died", "Ongoing", "Unknown"] as const;
const PAYMENT_STATUSES = ["Paid", "Outstanding", "Partially paid"] as const;
const COST_CATEGORIES = [
  "Feed",
  "Veterinary",
  "Seed / seedlings",
  "Fertiliser",
  "Labour",
  "Water",
  "Fuel",
  "Equipment",
  "Infrastructure",
  "Transport",
  "Other",
] as const;

const text = (key: string, label: string, aliases: string[] = [], required = false): CsvFieldSpec => ({
  key,
  label,
  aliases,
  required,
});
const date = (key: string, label: string, required = false): CsvFieldSpec => ({
  key,
  label,
  required,
  type: "date",
  example: "2026-09-01",
});
const num = (key: string, label: string): CsvFieldSpec => ({ key, label, type: "number" });
const bool = (key: string, label: string): CsvFieldSpec => ({ key, label, type: "boolean", example: "No" });

function build<T>(
  id: string,
  label: string,
  fields: CsvFieldSpec[],
  record: (data: Record<string, unknown>, makeId: () => string) => T,
  serialise: (row: T) => Record<string, string | number | boolean | null | undefined>,
  rules: (data: Record<string, unknown>) => string[] = () => []
): CsvRegisterSpec<T> {
  return {
    id,
    label,
    fields,
    parse(values, makeId) {
      const { data, issues } = coerceCsvRow(fields, values);
      for (const message of rules(data)) issues.push({ field: "Row", message });
      if (issues.length) return { issues };
      return { record: record(data, makeId) };
    },
    serialise,
  };
}

const str = (data: Record<string, unknown>, key: string) => String(data[key] ?? "");
const val = (data: Record<string, unknown>, key: string) => (data[key] as number | null) ?? null;

export function farmingCsvSpecs(config: FarmingConfig) {
  return {
    production: build<ProductionRecord>(
      "farming-production",
      "Crop production",
      [
        { key: "crop", label: "Crop", required: true, values: config.crops, example: config.crops[0] },
        { key: "plot", label: "Plot", values: config.plots, example: config.plots[0] },
        num("areaHa", "Area (ha)"),
        date("plantingDate", "Planting date"),
        date("harvestDate", "Harvest date"),
        num("yieldQuantity", "Yield quantity"),
        text("yieldUnit", "Yield unit", ["Unit"]),
        num("lossQuantity", "Loss quantity"),
        text("lossReason", "Loss reason"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        crop: str(d, "crop"),
        plot: str(d, "plot"),
        areaHa: val(d, "areaHa"),
        plantingDate: str(d, "plantingDate"),
        harvestDate: str(d, "harvestDate"),
        yieldQuantity: val(d, "yieldQuantity"),
        yieldUnit: str(d, "yieldUnit"),
        lossQuantity: val(d, "lossQuantity"),
        lossReason: str(d, "lossReason"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        crop: r.crop,
        plot: r.plot,
        areaHa: r.areaHa,
        plantingDate: r.plantingDate,
        harvestDate: r.harvestDate,
        yieldQuantity: r.yieldQuantity,
        yieldUnit: r.yieldUnit,
        lossQuantity: r.lossQuantity,
        lossReason: r.lossReason,
        notes: r.notes,
      }),
      (d) => (typeof d.yieldQuantity === "number" && !d.yieldUnit ? ["A yield needs its unit"] : [])
    ),
    livestock: build<LivestockRecord>(
      "farming-livestock",
      "Livestock counts",
      [
        { key: "category", label: "Category", required: true, values: config.livestockCategories, example: config.livestockCategories[0] },
        text("breed", "Breed"),
        date("countDate", "Count date", true),
        num("headCount", "Head count"),
        num("breedingFemales", "Breeding females"),
        num("additions", "Additions"),
        num("soldOrRemoved", "Sold or removed"),
        text("location", "Location"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        category: (d.category ?? "") as LivestockRecord["category"],
        breed: str(d, "breed"),
        countDate: str(d, "countDate"),
        headCount: val(d, "headCount"),
        breedingFemales: val(d, "breedingFemales"),
        additions: val(d, "additions"),
        soldOrRemoved: val(d, "soldOrRemoved"),
        location: str(d, "location"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        category: r.category,
        breed: r.breed,
        countDate: r.countDate,
        headCount: r.headCount,
        breedingFemales: r.breedingFemales,
        additions: r.additions,
        soldOrRemoved: r.soldOrRemoved,
        location: r.location,
        notes: r.notes,
      })
    ),
    mortality: build<MortalityRecord>(
      "farming-mortality",
      "Mortality",
      [
        { key: "category", label: "Category", required: true, values: config.livestockCategories, example: config.livestockCategories[0] },
        date("date", "Date", true),
        num("headCount", "Head count"),
        { key: "cause", label: "Cause", values: config.mortalityCauses, example: config.mortalityCauses[0] },
        text("causeDetail", "Cause detail"),
        bool("postMortemDone", "Post-mortem done"),
        bool("countedInRate", "Counted in rate"),
        text("disposalMethod", "Disposal method"),
        text("reportedBy", "Reported by"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        category: (d.category ?? "") as MortalityRecord["category"],
        date: str(d, "date"),
        headCount: val(d, "headCount"),
        cause: (d.cause ?? "") as MortalityRecord["cause"],
        causeDetail: str(d, "causeDetail"),
        postMortemDone: d.postMortemDone === true,
        countedInRate: d.countedInRate === true,
        disposalMethod: str(d, "disposalMethod"),
        reportedBy: str(d, "reportedBy"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        category: r.category,
        date: r.date,
        headCount: r.headCount,
        cause: r.cause,
        causeDetail: r.causeDetail,
        postMortemDone: r.postMortemDone ? "Yes" : "No",
        countedInRate: r.countedInRate ? "Yes" : "No",
        disposalMethod: r.disposalMethod,
        reportedBy: r.reportedBy,
        notes: r.notes,
      })
    ),
    disease: build<DiseaseRecord>(
      "farming-disease",
      "Disease cases",
      [
        { key: "category", label: "Category", required: true, values: config.livestockCategories, example: config.livestockCategories[0] },
        date("onsetDate", "Onset date", true),
        { key: "disease", label: "Disease", required: true, values: config.diseases, example: config.diseases[0] },
        num("headCount", "Head count"),
        bool("diagnosisConfirmed", "Diagnosis confirmed"),
        text("treatmentGiven", "Treatment given"),
        date("treatmentEndDate", "Treatment end date"),
        { key: "outcome", label: "Outcome", values: DISEASE_OUTCOMES, example: "Recovered" },
        date("reportedToStateVet", "Reported to state vet"),
        bool("vetConsulted", "Vet consulted"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        category: (d.category ?? "") as DiseaseRecord["category"],
        onsetDate: str(d, "onsetDate"),
        disease: str(d, "disease"),
        headCount: val(d, "headCount"),
        diagnosisConfirmed: d.diagnosisConfirmed === true,
        treatmentGiven: str(d, "treatmentGiven"),
        treatmentEndDate: str(d, "treatmentEndDate"),
        outcome: (d.outcome ?? "") as DiseaseRecord["outcome"],
        reportedToStateVet: str(d, "reportedToStateVet"),
        vetConsulted: d.vetConsulted === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        category: r.category,
        onsetDate: r.onsetDate,
        disease: r.disease,
        headCount: r.headCount,
        diagnosisConfirmed: r.diagnosisConfirmed ? "Yes" : "No",
        treatmentGiven: r.treatmentGiven,
        treatmentEndDate: r.treatmentEndDate,
        outcome: r.outcome,
        reportedToStateVet: r.reportedToStateVet,
        vetConsulted: r.vetConsulted ? "Yes" : "No",
        notes: r.notes,
      })
    ),
    water: build<WaterRecord>(
      "farming-water",
      "Water readings",
      [
        { key: "source", label: "Source", required: true, values: config.waterSources, example: config.waterSources[0] },
        date("readingDate", "Reading date", true),
        num("volumeUsed", "Volume used"),
        text("volumeUnit", "Volume unit", ["Unit"]),
        text("meterPoint", "Meter point", ["Meter"]),
        text("licenceReference", "Licence reference"),
        date("licenceExpiry", "Licence expiry"),
        text("use", "Use"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        source: (d.source ?? "") as WaterRecord["source"],
        readingDate: str(d, "readingDate"),
        volumeUsed: val(d, "volumeUsed"),
        volumeUnit: str(d, "volumeUnit"),
        meterPoint: str(d, "meterPoint"),
        licenceReference: str(d, "licenceReference"),
        licenceExpiry: str(d, "licenceExpiry"),
        use: str(d, "use"),
        notes: str(d, "notes"),
      }),
      (r) => ({
        source: r.source,
        readingDate: r.readingDate,
        volumeUsed: r.volumeUsed,
        volumeUnit: r.volumeUnit,
        meterPoint: r.meterPoint,
        licenceReference: r.licenceReference,
        licenceExpiry: r.licenceExpiry,
        use: r.use,
        notes: r.notes,
      })
    ),
    sales: build<SalesRecord>(
      "farming-sales",
      "Sales",
      [
        date("saleDate", "Sale date", true),
        { key: "product", label: "Product", required: true, values: config.crops, example: config.crops[0] },
        { key: "channel", label: "Channel", values: config.salesChannels, example: config.salesChannels[0] },
        num("quantity", "Quantity"),
        text("unit", "Unit"),
        num("unitPrice", "Unit price"),
        text("buyer", "Buyer"),
        { key: "paymentStatus", label: "Payment status", values: PAYMENT_STATUSES, example: "Paid" },
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        saleDate: str(d, "saleDate"),
        product: str(d, "product"),
        channel: str(d, "channel"),
        quantity: val(d, "quantity"),
        unit: str(d, "unit"),
        unitPrice: val(d, "unitPrice"),
        buyer: str(d, "buyer"),
        paymentStatus: (d.paymentStatus ?? "") as SalesRecord["paymentStatus"],
        notes: str(d, "notes"),
      }),
      (r) => ({
        saleDate: r.saleDate,
        product: r.product,
        channel: r.channel,
        quantity: r.quantity,
        unit: r.unit,
        unitPrice: r.unitPrice,
        buyer: r.buyer,
        paymentStatus: r.paymentStatus,
        notes: r.notes,
      }),
      (d) => (typeof d.quantity === "number" && !d.unit ? ["A sale quantity needs its unit"] : [])
    ),
    costs: build<CostRecord>(
      "farming-costs",
      "Costs",
      [
        date("date", "Date", true),
        { key: "category", label: "Category", required: true, values: COST_CATEGORIES, example: "Feed" },
        { key: "costCentre", label: "Cost centre", values: config.costCentres, example: config.costCentres[0] },
        num("amount", "Amount"),
        text("supplier", "Supplier"),
        text("reference", "Reference", ["Invoice"]),
        bool("paid", "Paid"),
        text("notes", "Notes"),
      ],
      (d, makeId) => ({
        id: makeId(),
        createdAt: new Date().toISOString(),
        date: str(d, "date"),
        category: (d.category ?? "") as CostRecord["category"],
        costCentre: str(d, "costCentre"),
        amount: val(d, "amount"),
        supplier: str(d, "supplier"),
        reference: str(d, "reference"),
        paid: d.paid === true,
        notes: str(d, "notes"),
      }),
      (r) => ({
        date: r.date,
        category: r.category,
        costCentre: r.costCentre,
        amount: r.amount,
        supplier: r.supplier,
        reference: r.reference,
        paid: r.paid ? "Yes" : "No",
        notes: r.notes,
      })
    ),
  };
}
