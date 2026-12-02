<?php

namespace App\Console\Commands;

use App\Services\Oday\Market\MarketRatesService;
use Illuminate\Console\Command;

class RefreshOdayMarketRatesCommand extends Command
{
    protected $signature = 'oday:market-rates-refresh {--gold-only : Refresh gold spot only}';

    protected $description = 'Refresh ODAY dashboard market FX (hourly) and gold spot caches.';

    public function handle(MarketRatesService $market): int
    {
        if ($this->option('gold-only')) {
            $market->refreshGoldOnly();
            $this->info('Gold snapshot refreshed.');

            return self::SUCCESS;
        }

        $market->refreshAll(true);
        $this->info('FX and gold snapshots refreshed.');

        return self::SUCCESS;
    }
}