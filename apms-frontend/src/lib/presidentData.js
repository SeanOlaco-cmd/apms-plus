import useApi from "./useApi";
import { ENROLLMENT_YEARS, byTime, periodShort, yearLabel } from "./academic";
import { latestBy } from "./format";
import { combinePerformance } from "./performance";

// Everything the President pages show. Loaded once per page.
export function usePresidentData() {
  const enr = useApi("/enrollment");
  const ret = useApi("/retention-reports");
  const emp = useApi("/employees");
  const ach = useApi("/dept-achievements");
  const logs = useApi("/class-monitoring-logs");
  const perf = useApi("/student-performance");
  return {
    enr: enr.data, ret: ret.data, emp: emp.data, ach: ach.data, logs: logs.data, perf: perf.data ?? [],
    loading: enr.loading || ret.loading || emp.loading || ach.loading || logs.loading || perf.loading,
  };
}

const sum = (rows, pick) => rows.reduce((t, r) => t + Number(pick(r) ?? 0), 0);

export function facultyCounts(rows) {
  const count = (test) => rows.filter(test).length;
  return {
    total: rows.length,
    fullTime: count((r) => r.employment_type === "full_time"),
    partTime: count((r) => r.employment_type === "part_time"),
    masteral: count((r) => r.highest_education === "masters"),
    doctorate: count((r) => r.highest_education === "doctorate"),
    takingMasteral: count((r) => r.pursuing_degree === "masters"),
    takingDoctorate: count((r) => r.pursuing_degree === "doctorate"),
  };
}

// College-wide numbers for the selected academic year or semester (approved data only).
export function collegeSummary(data, { schools, programs, periods, inYear }) {
  const approved = (rows) => rows.filter((r) => r.status === "approved" && inYear(r));
  const yearEnr = approved(data.enr);
  const latest = programs.map((p) => ({ p, report: latestBy(yearEnr.filter((r) => r.program_id === p.id)) }));
  const forSchool = (s) => latest.filter((x) => x.p.school_id === s.id);

  const bySchool = schools.map((s) => ({
    id: s.id, label: s.code, name: s.name, value: sum(forSchool(s), (x) => x.report?.total_enrolled),
  }));
  const byYear = ENROLLMENT_YEARS.map((y) => ({
    label: yearLabel(y),
    values: schools.map((s) => sum(forSchool(s), (x) => Number(x.report?.[`y${y}_new`] ?? 0) + Number(x.report?.[`y${y}_old`] ?? 0))),
  }));
  // Academic performance: the latest approved report of each program, added per school and college-wide.
  const yearPerf = approved(data.perf ?? []);
  const perfLatest = programs.map((p) => ({ p, report: latestBy(yearPerf.filter((r) => r.program_id === p.id)) }));
  const perfBySchool = schools.map((s) => ({
    id: s.id, label: s.code, name: s.name,
    ...combinePerformance(perfLatest.filter((x) => x.p.school_id === s.id).map((x) => x.report)),
  }));

  return {
    performance: combinePerformance(perfLatest.map((x) => x.report)),
    perfBySchool,
    totalEnrolled: sum(bySchool, (r) => r.value),
    bySchool,
    byYear,
    reporting: latest.filter((x) => x.report).length,
    programCount: programs.length,
    dropouts: sum(approved(data.ret), (r) => r.type_counts?.dropped),
    faculty: facultyCounts(approved(data.emp)),
    achievements: approved(data.ach),
    logs: data.logs.filter(inYear),
  };
}

/*
 * Enrollees over time, oldest first, with the selection tagged "Current" and the
 * one before it "Previous". With one semester picked the points are semesters;
 * with a whole school year picked they are school years (latest report per program).
 * `match(r)` limits the reports (e.g. to one school or program); approved only by default.
 */
export function enrollmentTrend(enr, { periods, programs, pickedPeriod, year, prevPeriod, prevYear }, match = () => true, statuses = ["approved"]) {
  const ok = enr.filter((r) => statuses.includes(r.status) && match(r));
  const latestTotal = (rows) => programs.reduce((t, p) => t + Number(latestBy(rows.filter((r) => r.program_id === p.id))?.total_enrolled ?? 0), 0);
  if (pickedPeriod || !year) {
    return [...periods].sort(byTime)
      .map((p) => ({
        label: periodShort(p),
        value: latestTotal(ok.filter((r) => Number(r.academic_period_id) === p.id)),
        tag: pickedPeriod?.id === p.id ? "Current" : prevPeriod?.id === p.id ? "Previous" : undefined,
      }))
      .filter((pt) => pt.value > 0 || pt.tag);
  }
  const yearOf = (r) => r.academic_period?.school_year ?? periods.find((p) => p.id === Number(r.academic_period_id))?.school_year;
  return [...new Set(periods.map((p) => p.school_year))].sort()
    .map((y) => ({
      label: `AY ${y.replace("-", "–")}`,
      value: latestTotal(ok.filter((r) => yearOf(r) === y)),
      tag: y === year ? "Current" : y === prevYear ? "Previous" : undefined,
    }))
    .filter((pt) => pt.value > 0 || pt.tag);
}

// One school's numbers for the selected academic year or semester.
export function departmentSummary(data, schoolId, { programs, modules, inYear }) {
  const approved = (rows) => rows.filter((r) => r.status === "approved" && inYear(r) && r.school_id === schoolId);
  const enrRows = approved(data.enr);
  const retRows = approved(data.ret);
  const perfRows = approved(data.perf ?? []);
  const perProgram = programs.filter((p) => p.school_id === schoolId).map((p) => {
    const e = latestBy(enrRows.filter((r) => r.program_id === p.id));
    const t = (type) => sum(retRows.filter((r) => r.program_id === p.id), (r) => r.type_counts?.[type]);
    const sp = latestBy(perfRows.filter((r) => r.program_id === p.id));
    return { p, e, sp, dropped: t("dropped"), tIn: t("transferee_in"), tOut: t("transferee_out"), sIn: t("shiftee_in"), sOut: t("shiftee_out") };
  });
  return {
    perProgram,
    performance: combinePerformance(perProgram.map((x) => x.sp)),
    totalEnrolled: sum(perProgram, (x) => x.e?.total_enrolled),
    faculty: facultyCounts(approved(data.emp)),
    achievements: approved(data.ach),
    modules: modules.filter((m) => m.school_id === schoolId),
    logs: data.logs.filter((r) => inYear(r) && r.school_id === schoolId),
  };
}

// "AY 2027–2028 · 1st Semester" or "AY 2027–2028 (whole year)".
export function selectionLabel({ pickedPeriod, year }) {
  if (pickedPeriod) {
    const sem = pickedPeriod.semester === "Summer" ? "Summer" : `${pickedPeriod.semester} Semester`;
    return `AY ${pickedPeriod.school_year.replace("-", "–")} · ${sem}`;
  }
  return year ? `AY ${year.replace("-", "–")} (whole year)` : "All periods";
}

// "Level 3 · BSIT · 3rd Year": every filled field of an achievement except the name and notes.
export function achievementDetails(record, cellValue) {
  const fields = (record.module?.fields ?? []).filter((f) => !["recipient_name", "notes"].includes(f.key));
  const parts = fields.map((f) => cellValue(record, f)).filter((v) => v !== "—");
  return parts.length ? parts.join(" · ") : "—";
}
