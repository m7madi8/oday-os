<?php

namespace App\Services\Oday;

use RuntimeException;

class DeadDebtConflictException extends RuntimeException
{
    /**
     * @param  array<string, mixed>  $record
     */
    public function __construct(
        public readonly int $serverRevision,
        public readonly array $record,
    ) {
        parent::__construct('conflict');
    }
}
