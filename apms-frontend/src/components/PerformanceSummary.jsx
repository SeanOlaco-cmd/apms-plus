import { Award, BarChart3, GraduationCap, Users } from "lucide-react";
import { num } from "../lib/format";
import { STANDINGS, gwaText, rateText } from "../lib/performance";
import { StackBar } from "./charts";
import { Tile, TileGrid } from "./ui";

/*
 * Academic Performance numbers for one report (or several combined with
 * combinePerformance). Used by the Department Head, the Dean/VPAA review
 * page and the President's pages.
 *   report:   { total_students, passing, failing, incomplete, dropped, passing_rate, average_gwa, latin_honors }
 *   previous: the same shape for the period before (optional). When given,
 *             each tile shows ▲▼ against it.
 */
export default function PerformanceSummary({ report, previous = null, previousLabel = "previous" }) {
  const delta = (key, suffix = "") => (previous
    ? { now: Number(report?.[key] ?? 0), before: previous[key] === null ? null : Number(previous[key] ?? 0), label: previousLabel, suffix }
    : undefined);
  const prevGwa = previous && Number(previous.average_gwa) > 0 ? ` · was ${gwaText(previous.average_gwa)}` : "";

  return (
    <>
      <TileGrid min="10rem">
        <Tile icon={Users} tone="lavender" label="Students Counted" value={num(report?.total_students)}
          note="every student counted once" delta={delta("total_students")} />
        <Tile icon={BarChart3} tone="green" label="Passing Rate" value={rateText(report?.passing_rate)}
          note={`${num(report?.passing)} passed all subjects`} delta={delta("passing_rate", "%")} />
        <Tile icon={GraduationCap} tone="blue" label="Average GWA" value={gwaText(report?.average_gwa)}
          note={`1.00 is the highest grade${prevGwa}`} />
        <Tile icon={Award} tone="orange" label="Honor Students" value={num(report?.latin_honors)}
          note="Dean's List / with honors" delta={delta("latin_honors")} />
      </TileGrid>
      <div className="mt-4">
        <p className="ap-label">Students by standing</p>
        <StackBar label="Students by standing"
          parts={STANDINGS.map((s) => ({ name: s.label, value: Number(report?.[s.key] ?? 0), color: s.color }))} />
      </div>
    </>
  );
}
