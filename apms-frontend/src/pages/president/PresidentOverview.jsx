import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Award, Briefcase, ClipboardList, GraduationCap, PieChart as PieIcon, Presentation, UserMinus, Users } from "lucide-react";
import { ColumnChart } from "../../components/charts";
import PerformanceSummary from "../../components/PerformanceSummary";
import { gwaText } from "../../lib/performance";
import { useAcademic } from "../../context/AcademicContext";
import { num } from "../../lib/format";
import { cellValue } from "../../lib/deptAchievements";
import { achievementDetails, collegeSummary, enrollmentTrend, usePresidentData } from "../../lib/presidentData";
import ClassMonitoringAnalytics from "../../components/ClassMonitoringAnalytics";
import { EnrollmentTrend, YearLevelChart } from "../../components/EnrollmentCharts";
import { FacultyTiles } from "../../components/DepartmentReport";
import PieChart from "../../components/PieChart";
import {
  Button, Card, Empty, Loading, PageHeader, PagerNav, Pills, SearchBox, SectionTitle, Tile, TileGrid, usePager,
} from "../../components/ui";

export default function PresidentOverview() {
  const navigate = useNavigate();
  const academic = useAcademic();
  const { schools, programs, periods, inYear, inPrevious, hasPrevious, previousLabel } = academic;
  const data = usePresidentData();
  const [moduleId, setModuleId] = useState("all");
  const [query, setQuery] = useState("");

  // The President only works with fully approved data.
  const c = collegeSummary(data, { schools, programs, periods, inYear });
  // The same numbers for the period before, to compare with.
  const before = hasPrevious ? collegeSummary(data, { schools, programs, periods, inYear: inPrevious }) : null;
  const vs = (now, then, invert = false) => ({ now, before: before ? then : null, invert, label: previousLabel });
  const trend = enrollmentTrend(data.enr, academic);
  const loading = data.loading;

  const moduleOptions = [
    { value: "all", label: "All" },
    ...[...new Map(c.achievements.map((r) => [r.module_id, r])).values()].map((r) => ({
      value: String(r.module_id),
      label: `${r.school?.code ? `${r.school.code} · ` : ""}${r.module?.name ?? "Achievement"}`,
    })),
  ];
  const needle = query.trim().toLowerCase();
  const achievementRows = c.achievements
    .filter((r) => moduleId === "all" || String(r.module_id) === moduleId)
    .filter((r) => !needle || (r.recipient_name ?? "").toLowerCase().includes(needle))
    .sort((a, b) => String(a.school?.code).localeCompare(String(b.school?.code))
      || String(a.module?.name).localeCompare(String(b.module?.name))
      || String(a.recipient_name).localeCompare(String(b.recipient_name)));
  const pager = usePager(achievementRows, 5, `${moduleId}|${needle}`);

  return (
    <>
      <PageHeader eyebrow="College President Dashboard" title="College Overview"
        subtitle="Enrollment, retention and academic performance across the college, based on fully approved reports."
        right={<Button icon={Presentation} onClick={() => navigate("/dashboard/print")}>Print &amp; Present</Button>} />

      <Card>
        {loading ? <Loading /> : (
          <TileGrid min="10rem">
            <Tile icon={Users} tone="lavender" label="Total Enrollees" value={num(c.totalEnrolled)} note="latest approved report per program"
              delta={vs(c.totalEnrolled, before?.totalEnrolled)} />
            <Tile icon={ClipboardList} tone="blue" label="Programs Reporting" value={`${c.reporting} / ${c.programCount}`} note="with an approved report"
              delta={vs(c.reporting, before?.reporting)} />
            <Tile icon={UserMinus} tone="red" label="Total Dropouts" value={num(c.dropouts)} note="selected period"
              delta={vs(c.dropouts, before?.dropouts, true)} />
          </TileGrid>
        )}
      </Card>

      <Card>
        <SectionTitle icon={GraduationCap} tone="green" title="Academic Performance"
          subtitle="College-wide student standings, passing rate and average GWA (latest approved report per program)." />
        {loading ? <Loading /> : !c.performance.reports ? <Empty>No approved academic performance reports for this period yet.</Empty> : (
          <>
            <PerformanceSummary report={c.performance}
              previous={before?.performance?.reports ? before.performance : null} previousLabel={previousLabel} />
            <div className="mt-4">
              <p className="ap-label">Passing rate per school</p>
              <ColumnChart label="Passing rate per school" legend={false}
                categories={c.perfBySchool.map((s) => s.label)}
                series={[{ name: "Passing rate", color: "#1f9d61", values: c.perfBySchool.map((s) => Number((s.passing_rate ?? 0).toFixed(1))) }]}
                format={(v) => `${Number(v).toLocaleString("en-US", { maximumFractionDigits: 1 })}%`} />
              <p className="ap-hint">
                Average GWA per school: {c.perfBySchool.filter((s) => s.reports).map((s) => `${s.label} ${gwaText(s.average_gwa)}`).join(" · ") || "—"}
              </p>
            </div>
          </>
        )}
      </Card>

      <Card>
        <SectionTitle icon={PieIcon} tone="lavender" title="Students per School"
          subtitle="Share of the college's enrollees in each school (latest approved report per program)." />
        {loading ? <Loading /> : c.totalEnrolled === 0 ? <Empty>No approved enrollment reports for this period yet.</Empty>
          : <PieChart rows={c.bySchool} title="Students per school" centerLabel="enrollees"
            previous={before?.totalEnrolled ? before.bySchool : null} previousLabel={previousLabel} />}
      </Card>

      <Card>
        <SectionTitle icon={Briefcase} tone="green" title="Faculty" subtitle={`${num(c.faculty.total)} approved faculty records`} />
        <FacultyTiles faculty={c.faculty} />
      </Card>

      <Card>
        <SectionTitle icon={Users} tone="blue" title="Enrollment by Year Level"
          subtitle="Students per year level, compared with the previous period or split by school." />
        {loading ? <Loading /> : c.totalEnrolled === 0 ? <Empty>No approved enrollment reports for this period yet.</Empty>
          : <YearLevelChart rows={c.byYear} previousRows={before?.byYear ?? null} groups={schools.map((s) => s.code)} previousLabel={previousLabel} />}
      </Card>

      <Card>
        <SectionTitle icon={Users} tone="orange" title="Enrollment Trend"
          subtitle="College-wide enrollees over time (approved reports). The selected period is highlighted." />
        {loading ? <Loading /> : <EnrollmentTrend points={trend} />}
      </Card>

      <ClassMonitoringAnalytics logs={c.logs} previousLogs={before ? before.logs : null} schools={schools} />

      <Card>
        <SectionTitle icon={Award} tone="orange" title="Departmental Achievements"
          subtitle={`Approved achievements and board exam passers · ${num(c.achievements.length)} in the selected period.`}
          right={<PagerNav pager={pager} label="achievements" />} />
        {loading ? <Loading /> : c.achievements.length === 0 ? <Empty>No approved achievements for this period yet.</Empty> : (
          <>
            <div className="ap-toolbar mb-4">
              <SearchBox value={query} onChange={setQuery} placeholder="Search a name…" />
              <Pills label="Achievement" options={moduleOptions} value={moduleId} onChange={setModuleId} />
            </div>
            {achievementRows.length === 0 ? <Empty>No names match this search.</Empty> : (
              <div className="ap-table-wrap">
                <table className="ap-table">
                  <thead>
                    <tr>{["Name", "School", "Achievement", "Details"].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {pager.rows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-3 px-4 strong">{r.recipient_name}</td>
                        <td className="py-3 px-4">{r.school?.code ?? "—"}</td>
                        <td className="py-3 px-4">{r.module?.name ?? "—"}</td>
                        <td className="py-3 px-4">{achievementDetails(r, cellValue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </Card>
    </>
  );
}
