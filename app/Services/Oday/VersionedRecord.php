<?php

namespace App\Services\Oday;

use App\Models\Client;
use App\Models\Invoice;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Optional optimistic precondition for the canonical ODAY dashboard.
 * An opaque content hash also detects updates within the same timestamp second.
 * Legacy Invoice Ninja clients which do not send it keep their existing contract.
 */
final class VersionedRecord
{
    public static function version(Model $record): string
    {
        $data = $record->getRawOriginal();
        ksort($data);
        $contacts = [];
        if ($record instanceof Client) {
            foreach ($record->contacts as $contact) {
                $attributes = $contact->getRawOriginal();
                ksort($attributes);
                $contacts[$contact->getKey()] = $attributes;
            }
            ksort($contacts);
        }

        return hash('sha256', json_encode([$data, $contacts], JSON_THROW_ON_ERROR));
    }

    public static function update(Request $request, Model $record, callable $save)
    {
        if (! $request->has('expected_record_version')) {
            return $save($record);
        }

        $expected = $request->input('expected_record_version');
        if (! is_string($expected) || ! preg_match('/^[a-f0-9]{64}$/D', $expected)) {
            return response()->json(['message' => 'نسخة السجل غير صالحة. أعد فتح السجل.'], 422);
        }

        return DB::transaction(function () use ($request, $record, $expected, $save) {
            $user = $request->user();
            $fresh = $record->newQuery()->withTrashed()
                ->whereKey($record->getKey())->where('company_id', $user->companyId())
                ->lockForUpdate()->firstOrFail();

            abort_unless($user->can('edit', $fresh), 403);

            if (! hash_equals(self::version($fresh), $expected)) {
                return response()->json([
                    'message' => 'تم تعديل السجل من جهاز آخر. أعد فتحه قبل الحفظ.',
                    'code' => 'record_version_conflict',
                ], 409);
            }

            // The ODAY editing workflow requires a correction/reversal, not
            // rewriting the amount/lines of a posted or partially paid invoice.
            if ($fresh instanceof Invoice && $request->hasAny(['line_items', 'amount', 'discount', 'tax_rate1', 'tax_rate2', 'tax_rate3'])
                && ((int) $fresh->status_id >= Invoice::STATUS_PARTIAL
                    || bccomp((string) $fresh->balance, (string) $fresh->amount, 6) < 0)) {
                return response()->json([
                    'message' => 'الفاتورة المدفوعة أو الجزئية لا تُعدّل. استخدم التصحيح أو الإلغاء.',
                    'code' => 'invoice_financially_locked',
                ], 409);
            }

            // This transport field is not part of the underlying repository payload.
            $request->request->remove('expected_record_version');
            $request->json()->remove('expected_record_version');

            return $save($fresh);
        });
    }
}
