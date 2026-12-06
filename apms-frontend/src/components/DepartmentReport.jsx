import { Award, Briefcase, GraduationCap, Users } from "lucide-react";
import { gwaText, rateText } from "../lib/performance";
import PerformanceSummary from "./PerformanceSummary";
import { programName } from "../lib/academic";
import { num } from "../lib/format";
import { cellValue } from "../lib/deptAchievements";
import { achievementDetails } from "../lib/presidentData";
import ClassMonitoringAnalytics from "./ClassMonitoringAnalytics";
import { Card, Empty, PagerNav, SectionTitle, Tile, TileGrid, usePager } from "./ui";

export function FacultyTiles({ faculty }) {
  return (
    <TileGrid min="9rem">
      <Tile icon={Briefcase} tone="green" label="Full-time" value={num(faculty.fullTime)} />
      <Tile icon={Briefcase} tone="lavender" label="Part-time" value={num(faculty.partTime)} />
      <Tile icon={GraduationCap} tone="orange" label="Masteral" value={num(faculty.masteral)} note={`${num(faculty.takingMasteral)} currently taking`} />
      <Tile icon={GraduationCap} tone="red" label="Doctorate" value={num(faculty.doctorate)} note={`${num(faculty.takingDoctorate)} currently taking`} />
    </TileGrid>
  );
}

// One school's approved data: enrollment, retention and academic performance per program, faculty,
// achievements and class monitoring. Used by Reports per Department, the
// printed report and the presentation.
export default function DepartmentReport({ summary, previousLogs = null, showMonitoring = true, paged = true }) {
  const { perProgram, faculty, achievements, modules, logs } = summary;
  const nothing = perProgram.every((x) => !x.e && !x.dropped);
  const sorted = [...achievements]
    .sort((x, y) => String(x.module?.name).localeCompare(String(y.module?.name))
      || String(x.recipient_name).localeCompare(String(y.recipient_name)));
  const pager = usePager(sorted, paged ? 5 : Math.max(1, sorted.length), summary.perProgram[0]?.p?.school_id ?? "");

  return (
    <>
      <Card>
        <SectionTitle icon={Users} tone="green" title="Enrollment & Retention"
          subtitle={`${num(summary.totalEnrolled)} students · latest approved enrollment report and retention per program.`} />
        {nothing ? <Empty>No approved reports for this department yet.</Empty> : (
          <div className="ap-table-wrap">
            <table className="ap-table">
              <thead>
                <tr>{["Program", "Total Students", "New", "Old", "Dropped", "Transferee In/Out", "Shiftee In/Out"].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}</tr>
              </thead>
              <tbody>
                {perProgram.map(({ p, e, dropped, tIn, tOut, sIn, sOut }) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 strong">{programName(p)}</td>
                    <td className="py-3 px-4">{e ? num(e.total_enrolled) : "—"}</td>
                    <td className="py-3 px-4">{e ? num(e.new_students) : "—"}</td>
                    <td className="py-3 px-4">{e ? num(e.old_students) : "—"}</td>
                    <td className="py-3 px-4">{num(dropped)}</td>
                    <td className="py-3 px-4">{tIn} / {tOut}</td>
                    <td className="py-3 px-4">{sIn} / {sOut}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle icon={GraduationCap} tone="green" title="Academic Performance"
          subtitle="Latest approved academic performance report per program: student standings, passing rate and average GWA." />
        {!summary.performance?.reports ? <Empty>No approved academic performance reports for this department yet.</Empty> : (
          <>
            <PerformanceSummary report={summary.performance} />
            <div className="ap-table-wrap mt-4">
              <table className="ap-table">
                <thead>
                  <tr>{["Program", "Students", "Passed", "Failing", "INC", "Dropped", "Passing Rate", "Average GWA", "Honor Students"].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {perProgram.map(({ p, sp }) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 strong">{programName(p)}</td>
                      <td className="py-3 px-4">{sp ? num(sp.total_students) : "—"}</td>
                      <td className="py-3 px-4">{sp ? num(sp.passing) : "—"}</td>
                      <td className="py-3 px-4">{sp ? num(sp.failing) : "—"}</td>
                      <td className="py-3 px-4">{sp ? num(sp.incomplete) : "—"}</td>
                      <td className="py-3 px-4">{sp ? num(sp.dropped) : "—"}</td>
                      <td className="py-3 px-4">{sp ? rateText(sp.passing_rate) : "—"}</td>
                      <td className="py-3 px-4">{sp ? gwaText(sp.average_gwa) : "—"}</td>
                      <td className="py-3 px-4">{sp ? num(sp.latin_honors) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <Card>
        <SectionTitle icon={Briefcase} tone="blue" title="Faculty Employment Status" subtitle={`${num(faculty.total)} approved faculty records`} />
        <FacultyTiles faculty={faculty} />
      </Card>

      <Card>
        <SectionTitle icon={Award} tone="orange" title="Departmental Achievements"
          subtitle="Approved achievements and board exam passers of this department."
          right={paged ? <PagerNav pager={pager} label="achievements" /> : null} />
        {modules.length === 0 ? <Empty>No achievement module for this department.</Empty> : (
          <>
            <TileGrid min="10rem">
              {modules.map((m) => (
                <Tile key={m.id} icon={Award} tone="lavender" label={m.name}
                  value={num(achievements.filter((r) => r.module_id === m.id).length)} note="approved records" />
              ))}
            </TileGrid>
            {achievements.length === 0 ? <p className="ap-hint mt-3">No approved names for this period yet.</p> : (
              <div className="ap-table-wrap mt-4">
                <table className="ap-table">
                  <thead>
                    <tr>{["Name", "Achievement", "Details"].map((h) => <th key={h} className="py-3 px-4">{h}</th>)}</tr>
                  </thead>
                  <tbody>
                    {pager.rows.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 px-4 strong">{r.recipient_name}</td>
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

      {showMonitoring && <ClassMonitoringAnalytics logs={logs} previousLogs={previousLogs} showSchoolFilter={false} title="Class Monitoring" />}
    </>
  );
}
