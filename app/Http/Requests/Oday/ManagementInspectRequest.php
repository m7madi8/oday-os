<?php

namespace App\Http\Requests\Oday;

use App\Http\Requests\Request;
use App\Services\Oday\Management\OdayRecordManagementService;
use Illuminate\Validation\Rule;

class ManagementInspectRequest extends Request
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
        ];
    }

    public function messages(): array
    {
        return [
            'entity.required' => 'نوع السجل مطلوب',
            'entity.in' => 'نوع السجل غير مدعوم',
            'id.required' => 'معرّف السجل مطلوب',
        ];
    }
}
