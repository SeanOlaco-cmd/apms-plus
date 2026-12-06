<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Concerns\ScopesSubmissions;
use App\Models\StudentPerformance;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/*
 * Academic Performance reports (apms-plus). Works exactly like Enrollment:
 *   Department Head submits -> Dean pre-approves -> VPAA gives final approval
 *   -> the College President sees it.
 *
 * The Department Head types the number of students in each standing and the
 * program's average GWA. The total and the passing rate are worked out here,
 * so they can never disagree with the numbers typed.
 */
class StudentPerformanceController extends Controller
{
    use ScopesSubmissions;

    private const COUNT_FIELDS = ['passing', 'failing', 'incomplete', 'dropped'];

    private const RELATIONS = ['school', 'program', 'academicPeriod'];

    public function index(Request $request)
    {
        $query = StudentPerformance::with(self::RELATIONS);
        $user = $request->user();

        $this->scopeSubmissions($query, $user);
        if ($user->role === 'vpaa') {
            $query->whereIn('status', ['dean_approved', 'approved']);
        }

        return $query->get();
    }

    private function checkedPayload(Request $request, ?StudentPerformance $existing = null): array
    {
        $req = $existing ? 'sometimes' : 'required';
        $rules = [
            'academic_period_id' => "{$req}|exists:academic_periods,id",
            'average_gwa' => "{$req}|numeric|min:1|max:5",
            'latin_honors' => "{$req}|integer|min:0|max:100000",
            'notes' => 'nullable|string|max:2000',
        ];
        foreach (self::COUNT_FIELDS as $field) {
            $rules[$field] = "{$req}|integer|min:0|max:100000";
        }
        $request->validate($rules, [
            'average_gwa.min' => 'The average GWA must be between 1.00 and 5.00.',
            'average_gwa.max' => 'The average GWA must be between 1.00 and 5.00.',
        ]);

        $counts = [];
        foreach (self::COUNT_FIELDS as $field) {
            $counts[$field] = (int) $request->input($field, $existing->{$field} ?? 0);
        }
        $total = array_sum($counts);
        $honors = (int) $request->input('latin_honors', $existing->latin_honors ?? 0);

        if ($total === 0) {
            throw ValidationException::withMessages(['passing' => 'Enter the number of students for at least one standing.']);
        }
        if ($honors > $counts['passing']) {
            throw ValidationException::withMessages(['latin_honors' => 'Honor students cannot be more than the students who passed all subjects.']);
        }

        $payload = $counts + [
            'total_students' => $total,
            'passing_rate' => round($counts['passing'] / $total * 100, 2),
            'average_gwa' => round((float) $request->input('average_gwa', $existing->average_gwa ?? 0), 2),
            'latin_honors' => $honors,
            'notes' => $request->input('notes', $existing->notes ?? null),
        ];

        if ($request->filled('academic_period_id')) {
            $payload['academic_period_id'] = (int) $request->academic_period_id;
        }

        return $payload;
    }

    public function store(Request $request)
    {
        $user = $request->user();
        abort_unless($user->program_id, 422, 'Your account is not assigned to a program.');

        $data = $this->checkedPayload($request);

        $already = StudentPerformance::where('program_id', $user->program_id)
            ->where('academic_period_id', $data['academic_period_id'])->exists();
        if ($already) {
            throw ValidationException::withMessages([
                'academic_period_id' => 'Your program already has an academic performance report for this period. If it was returned, edit it from your submissions list.',
            ]);
        }

        $record = StudentPerformance::create($data + [
            'school_id' => $user->school_id,
            'program_id' => $user->program_id,
            'submitted_by' => $user->id,
            'status' => 'pending',
        ]);

        User::where('role', 'dean')->where('school_id', $user->school_id)->pluck('id')->each(fn ($id) => $this->notify(
            $id,
            'Academic performance report submitted',
            "{$user->name} submitted an academic performance report for your review.",
            ['category' => 'student_performance', 'record_id' => $record->id]
        ));

        return response()->json($record->load(self::RELATIONS), 201);
    }

    public function show(Request $request, StudentPerformance $studentPerformance)
    {
        $this->authorizeSubmissionView($request->user(), $studentPerformance);

        return $studentPerformance->load(self::RELATIONS);
    }

    public function resubmit(Request $request, StudentPerformance $studentPerformance)
    {
        $user = $request->user();
        abort_unless($studentPerformance->submitted_by === $user->id, 403, 'Not your submission.');
        abort_unless($studentPerformance->status === 'rejected', 403, 'Locked — cannot edit once submitted. You can only edit it after it is returned to you.');

        $data = $this->checkedPayload($request, $studentPerformance);

        $studentPerformance->update($data + [
            'status' => 'pending',
            'rejection_reason' => null,
            'rejected_by' => null,
            'approved_by' => null,
            'approved_at' => null,
            'vpaa_approved_by' => null,
            'vpaa_approved_at' => null,
        ]);

        User::where('role', 'dean')->where('school_id', $user->school_id)->pluck('id')->each(fn ($id) => $this->notify(
            $id,
            'Academic performance report resubmitted',
            "{$user->name} corrected and resubmitted an academic performance report for your review.",
            ['category' => 'student_performance', 'record_id' => $studentPerformance->id]
        ));

        return response()->json($studentPerformance->load(self::RELATIONS));
    }

    // Stage 1 — the Dean reviews a pending report from their own school.
    public function review(Request $request, StudentPerformance $studentPerformance)
    {
        $user = $request->user();
        abort_unless((int) $studentPerformance->school_id === (int) $user->school_id, 403, 'Not your school.');
        abort_unless($studentPerformance->status === 'pending', 403, 'Only pending submissions can be reviewed.');

        $request->validate([
            'status' => 'required|in:dean_approved,rejected',
            'rejection_reason' => 'required_if:status,rejected|nullable|string',
        ], ['rejection_reason.required_if' => 'Please give a reason for returning it.']);

        $approved = $request->status === 'dean_approved';
        $studentPerformance->update([
            'status' => $request->status,
            'rejection_reason' => $approved ? null : $request->rejection_reason,
            'rejected_by' => $approved ? null : $user->id,
            'approved_by' => $approved ? $user->id : null,
            'approved_at' => $approved ? now() : null,
        ]);

        $submittedDate = $studentPerformance->created_at->format('M j, Y');
        $this->notify(
            $studentPerformance->submitted_by,
            $approved ? 'Academic performance report approved' : 'Academic performance report returned',
            $approved
                ? "Your Academic Performance report from {$submittedDate} was approved by Dean {$user->name}."
                : "Your Academic Performance report from {$submittedDate} was returned by Dean {$user->name}: {$request->rejection_reason}",
            ['category' => 'student_performance', 'record_id' => $studentPerformance->id]
        );

        return response()->json($studentPerformance);
    }

    // Stage 2 — the VPAA reviews a Dean-approved report. Approving here makes
    // it visible on the President's dashboard.
    public function vpaaReview(Request $request, StudentPerformance $studentPerformance)
    {
        $user = $request->user();
        abort_unless($studentPerformance->status === 'dean_approved', 403, 'Only Dean-approved submissions can be reviewed by VPAA.');

        $request->validate([
            'status' => 'required|in:approved,rejected',
            'rejection_reason' => 'required_if:status,rejected|nullable|string',
        ], ['rejection_reason.required_if' => 'Please give a reason for returning it.']);

        $deanId = $studentPerformance->approved_by;
        $approved = $request->status === 'approved';

        $studentPerformance->update([
            'status' => $request->status,
            'rejection_reason' => $approved ? null : $request->rejection_reason,
            'rejected_by' => $approved ? null : $user->id,
            'vpaa_approved_by' => $approved ? $user->id : null,
            'vpaa_approved_at' => $approved ? now() : null,
        ]);

        $submittedDate = $studentPerformance->created_at->format('M j, Y');
        $data = ['category' => 'student_performance', 'record_id' => $studentPerformance->id];

        if ($approved) {
            $this->notify(
                $deanId,
                'Academic performance report approved by VPAA',
                "The Academic Performance report from {$submittedDate} that you approved was approved by VPAA {$user->name} and is now visible to the President.",
                $data
            );
        } else {
            $this->notify(
                $deanId,
                'Academic performance report needs revision',
                "VPAA {$user->name} sent back the Academic Performance report from {$submittedDate} — the Department Head's data needs revision: {$request->rejection_reason}",
                $data
            );
            $this->notify(
                $studentPerformance->submitted_by,
                'Your submission needs revision',
                "VPAA sent back your Academic Performance report from {$submittedDate} for revision: {$request->rejection_reason}",
                $data
            );
        }

        return response()->json($studentPerformance);
    }

    public function destroy(Request $request, StudentPerformance $studentPerformance)
    {
        $this->authorizeSubmissionDelete($request->user(), $studentPerformance);

        $studentPerformance->delete();

        return response()->json(['message' => 'Deleted successfully']);
    }
}
