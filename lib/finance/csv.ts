export type FinanceCsvExpense = {
  date: string;
  title: string;
  category: string;
  amount: number;
  paymentMethod: string;
};

function csvCell(value: string | number): string {
  const raw = String(value ?? "");
  const safe = /^[\\u0000-\\u0020]*[=+@-]/.test(raw) ? "'" + raw : raw;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function buildExpensesCsv(expenses: FinanceCsvExpense[]): string {
  const header = ["Date", "Description", "Category", "Amount (INR)", "Payment method"];
  const rows = expenses.map((expense) => [
    expense.date,
    expense.title,
    expense.category,
    Number.isFinite(expense.amount) ? expense.amount : "",
    expense.paymentMethod,
  ]);
  return "\\uFEFF" + [header, ...rows]
    .map((row) => row.map((cell) => csvCell(cell)).join(","))
    .join("\\r\\n");
}
