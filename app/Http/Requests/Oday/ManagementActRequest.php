<?php

namespace App\Http\Requests\Oday;

use App\Http\Requests\Request;
use App\Services\Oday\Management\OdayRecordManagementService;
use Illuminate\Validation\Rule;

class ManagementActRequest extends Request
{
    public function authorize(): bool
    {
        return (bool) auth()->user();
    }

    public function rules(): array
    {
        return [
            'entity' => ['required', 'string', Rule::in(OdayRecordManagementService::entityTypes())],
            'id' => ['required', 'string'],
            'action' => ['required', 'string', Rule::in(['archive', 'restore', 'delete', 'cancel'])],
            'reason' => ['nullable', 'string', 'max:2000'],
            'expected_updated_at' => ['nullable'],
            'confirm' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'entity.required' => 'نوع السجل مطلوب',
            'action.required' => 'الإجراء مطلوب',
            'action.in' => 'الإجراء غير مدعوم',
            'id.required' => 'معرّف السجل مطلوب',
        ];
    }
}
