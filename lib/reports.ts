/**
 * The three national-accounts reports for one question, as the board draws
 * them: sources on the right, uses on the left. A cell with a step is an
 * unknown, found at that step; a cell without one is given in the question.
 */
export type ReportCell = { label: string; symbol: string; value: number; step?: number };

export type ReportAccount = { title: string; right: ReportCell[]; left: ReportCell[] };

export type ReportBoard = {
  accounts: ReportAccount[];
  steps: string[];
  /** Replaces the default heading, for boards other than the three reports. */
  title?: string;
  /** Column names, right then left. Sources and uses when left out. */
  sides?: [string, string];
  /** Closing line once every step is shown. */
  note?: string;
};

export type ReportValues = {
  y: number;
  c: number;
  g: number;
  inv: number;
  sp: number;
  sb: number;
  sg: number;
  tn: number;
  /** IM − EX. Ignored when im and ex are given separately. */
  surplus: number;
  im?: number;
  ex?: number;
};

type Key = "Y" | "C" | "G" | "I" | "SP" | "SB" | "SG" | "TN" | "BD" | "TRADE" | "IM" | "EX";

/**
 * Builds the board. `order` lists the unknowns in the order they are found,
 * with the sentence that finds each one; everything else counts as given.
 * A value copied into several reports (G, I, the trade line) shares its step.
 */
export function threeReports(v: ReportValues, order: [Key, string][]): ReportBoard {
  const stepOf = new Map(order.map(([key], index) => [key, index + 1]));
  const cell = (key: Key, label: string, symbol: string, value: number): ReportCell => ({
    label,
    symbol,
    value,
    ...(stepOf.has(key) ? { step: stepOf.get(key) } : {}),
  });
  const separate = v.im !== undefined && v.ex !== undefined;
  const importSide = separate
    ? [cell("IM", "יבוא", "IM", v.im!)]
    : v.surplus >= 0
      ? [cell("TRADE", "עודף יבוא", "IM − EX", v.surplus)]
      : [];
  const exportSide = separate
    ? [cell("EX", "יצוא", "EX", v.ex!)]
    : v.surplus < 0
      ? [cell("TRADE", "עודף יצוא", "EX − IM", -v.surplus)]
      : [];
  const g = cell("G", "צריכה ציבורית", "G", v.g);
  const inv = cell("I", "השקעה נקייה במשק", "I", v.inv);
  return {
    accounts: [
      {
        title: "מקורות ושימושים",
        right: [cell("Y", "תוצר לאומי נקי", "Y", v.y), ...importSide],
        left: [cell("C", "צריכה פרטית", "C", v.c), g, inv, ...exportSide],
      },
      {
        title: "יצירת הון",
        right: [
          cell("SP", "חיסכון אישי", "SP", v.sp),
          cell("SB", "חיסכון עסקי", "SB", v.sb),
          cell("SG", "חיסכון ציבורי", "SG", v.sg),
          ...importSide,
        ],
        left: [inv, ...exportSide],
      },
      {
        title: "תקציב הממשלה",
        right: [cell("TN", "מסים נטו", "TN", v.tn), cell("BD", "גירעון תקציבי", "BD", -v.sg)],
        left: [g],
      },
    ],
    steps: order.map(([, text]) => text),
  };
}

export function sideTotal(cells: ReportCell[]) {
  return cells.reduce((sum, item) => sum + item.value, 0);
}
