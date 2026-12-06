import { latestBy } from "./format";

// The four standings a Department Head counts. Every student is counted once.
export const STANDINGS = [
  { key: "passing", label: "Passed all subjects", short: "Passed", color: "#1f9d61",
    hint: "Students with no failing grade and no incomplete." },
  { key: "failing", label: "With failing grade(s)", short: "Failing", color: "#c0262d",
    hint: "Students with at least one failing grade (5.00)." },
  { key: "incomplete", label: "With incomplete (INC)", short: "INC", color: "#d18a12",
    hint: "Students with an INC but no failing grade." },
  { key: "dropped", label: "Officially dropped", short: "Dropped", color: "#64748b",
    hint: "Students who officially dropped during the term." },
];

// "1.85" — GWA is always shown with two decimals. Lower is better (1.00 is the highest grade).
export const gwaText = (v) => (v === null || v === undefined || v === "" || Number(v) === 0 ? "—" : Number(v).toFixed(2));
export const rateText = (v) => (v === null || v === undefined ? "—" : `${Number(v).toFixed(1)}%`);

/*
 * Adds several programs' reports into one: totals, passing rate, and the
 * average GWA weighted by each program's number of students.
 */
export function combinePerformance(reports) {
  const rows = reports.filter(Boolean);
  const add = (key) => rows.reduce((t, r) => t + Number(r[key] ?? 0), 0);
  const total = add("total_students");
  const passing = add("passing");
  const graded = rows.filter((r) => Number(r.average_gwa) > 0);
  const gwaWeight = graded.reduce((t, r) => t + Number(r.total_students ?? 0), 0);
  return {
    reports: rows.length,
    total_students: total,
    passing,
    failing: add("failing"),
    incomplete: add("incomplete"),
    dropped: add("dropped"),
    latin_honors: add("latin_honors"),
    passing_rate: total ? (passing / total) * 100 : null,
    average_gwa: gwaWeight ? graded.reduce((t, r) => t + Number(r.average_gwa) * Number(r.total_students ?? 0), 0) / gwaWeight : null,
  };
}

// The latest approved report of each program inside the selection (same rule as Enrollment).
export const latestPerProgram = (rows, programs) =>
  programs.map((p) => ({ p, report: latestBy(rows.filter((r) => r.program_id === p.id)) }));
