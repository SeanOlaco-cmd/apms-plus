<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/*
 * Academic Performance (apms-plus): one report per program per academic period.
 * The Department Head counts every student of the program once, by their overall
 * standing at the end of the term (passed all subjects / has a failing grade /
 * has an incomplete / officially dropped), and gives the program's average GWA.
 * Flow is the same as Enrollment: DH -> Dean -> VPAA -> visible to the President.
 */
class StudentPerformance extends Model
{
    protected $table = 'student_performance';

    protected $fillable = [
        'school_id',
        'program_id',
        'academic_period_id',
        'total_students',
        'passing',
        'failing',
        'incomplete',
        'dropped',
        'passing_rate',
        'average_gwa',
        'latin_honors',
        'notes',
        'status',
        'rejection_reason',
        'submitted_by',
        'approved_by',
        'approved_at',
        'rejected_by',
        'vpaa_approved_by',
        'vpaa_approved_at',
    ];

    protected $casts = [
        'total_students' => 'integer',
        'passing' => 'integer',
        'failing' => 'integer',
        'incomplete' => 'integer',
        'dropped' => 'integer',
        'latin_honors' => 'integer',
        'passing_rate' => 'float',
        'average_gwa' => 'float',
        'approved_at' => 'datetime',
        'vpaa_approved_at' => 'datetime',
    ];

    public function school()
    {
        return $this->belongsTo(School::class);
    }

    public function program()
    {
        return $this->belongsTo(Program::class);
    }

    public function academicPeriod()
    {
        return $this->belongsTo(AcademicPeriod::class);
    }
}
