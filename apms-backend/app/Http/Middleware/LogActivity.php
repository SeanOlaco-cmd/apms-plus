<?php

namespace App\Http\Middleware;

use App\Models\ActivityLog;
use Closure;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Writes one line to the activity log for every change a signed-in user makes
 * (create, update, approve, return, delete …). Reading data is not logged.
 * Student names are never written here; records are referred to by number.
 */
class LogActivity
{
    private const SUBJECTS = [
        'enrollment' => 'enrollment report',
        'student-performance' => 'academic performance report',
        'retention-reports' => 'retention report',
        'retention-records' => 'retention record',
        'employees' => 'faculty record',
        'dept-achievements' => 'achievement record',
        'class-monitoring-logs' => 'class monitoring entry',
        'users' => 'user account',
        'academic-periods' => 'academic period',
        'backups' => 'backup',
        'schools' => 'school',
        'programs' => 'program',
        'student-cases' => 'student case',
        'password-requests' => 'password reset request',
    ];

    // Changes not worth logging (or logged elsewhere, like logout in the login history).
    private const SKIP = ['notifications', 'logout', 'logout-all'];

    // Records a Department Head or Dean sends back after correcting them.
    private const RESUBMITTED = ['enrollment', 'student-performance', 'employees', 'dept-achievements'];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        if (in_array($request->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)
            && $response->getStatusCode() < 400 && $request->user()) {
            try {
                $this->write($request, $response);
            } catch (\Throwable $e) {
                report($e); // a logging problem must never break the user's action
            }
        }

        return $response;
    }

    private function write(Request $request, Response $response): void
    {
        $route = $request->route();
        $uri = preg_replace('#^api/#', '', $route?->uri() ?? $request->path());
        $first = explode('/', $uri)[0];
        if (in_array($first, self::SKIP, true)) {
            return;
        }

        [$action, $subject] = $this->describe($request, $uri, $first);

        // The record the change was about: from the URL, or the new record's id.
        $model = collect($route?->parameters() ?? [])->first(fn ($p) => $p instanceof Model);
        $id = $model?->getKey();
        if (! $id && $request->method() === 'POST') {
            $body = json_decode((string) $response->getContent(), true);
            $id = $body['id'] ?? $body['user']['id'] ?? null;
        }

        $text = ucfirst("{$action} {$subject}") . ($id ? " #{$id}" : '') . $this->detail($request, $model, $first);

        $user = $request->user();
        ActivityLog::create([
            'user_id' => $user->id,
            'user_name' => $user->name,
            'role' => $user->role,
            'action' => mb_substr($action, 0, 40),
            'subject' => mb_substr($subject, 0, 60),
            'subject_id' => is_numeric($id) ? (int) $id : null,
            'description' => mb_substr($text, 0, 255),
            'ip' => $request->ip(),
        ]);
    }

    // [action, subject], e.g. ['approved', 'enrollment report'].
    private function describe(Request $request, string $uri, string $first): array
    {
        $subject = self::SUBJECTS[$first] ?? str_replace('-', ' ', $first);
        $method = $request->method();

        if (str_ends_with($uri, '/review') || str_ends_with($uri, '/vpaa-review')) {
            return [match ($request->input('status')) {
                'rejected' => 'returned',
                default => 'approved',
            }, $subject];
        }

        return match (true) {
            $uri === 'change-password' => ['changed', 'own password'],
            $uri === 'profile/username' => ['changed', 'own username'],
            $uri === 'profile/avatar' => [$method === 'DELETE' ? 'removed' : 'updated', 'own profile photo'],
            str_ends_with($uri, '/replace') => ['replaced', $subject],
            str_ends_with($uri, '/unlock') => ['unlocked', $subject],
            str_ends_with($uri, '/approve') => ['approved', $subject],
            str_ends_with($uri, '/deny') => ['denied', $subject],
            str_ends_with($uri, '/download') => ['downloaded', $subject],
            str_contains($uri, 'restore') => ['restored data from', $subject],
            $uri === 'dept-achievements/batch' => ['submitted ' . count((array) $request->input('people', [])), 'achievement records'],
            $uri === 'retention-reports' && $method === 'POST' => ['submitted', $subject],
            $method === 'POST' => ['created', $subject],
            $method === 'DELETE' => ['deleted', $subject],
            in_array($first, self::RESUBMITTED, true) && substr_count($uri, '/') === 1 => ['corrected and resubmitted', $subject],
            default => ['updated', $subject],
        };
    }

    // A little context: whose account, which program, which backup file.
    private function detail(Request $request, ?Model $model, string $first): string
    {
        if ($first === 'users' && $model) {
            $extra = $request->filled('password') && $request->method() !== 'POST' ? ', new password set' : '';
            return " ({$model->name}, @{$model->username}{$extra})";
        }
        if ($first === 'password-requests' && $model) {
            return " (@{$model->username})";
        }
        if ($first === 'backups') {
            $file = $request->route('filename') ?? $request->input('name');
            return $file ? " ({$file})" : '';
        }
        if ($model && isset($model->program_id) && method_exists($model, 'program')) {
            $code = $model->program?->code;
            return $code ? " ({$code})" : '';
        }

        return '';
    }
}
