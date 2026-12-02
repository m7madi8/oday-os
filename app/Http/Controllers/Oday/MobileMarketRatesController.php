<?php

namespace App\Http\Controllers\Oday;

use App\Http\Controllers\Controller;
use App\Services\Oday\Market\MarketRatesService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class MobileMarketRatesController extends Controller
{
    public function show(MarketRatesService $market): JsonResponse
    {
        return response()->json($market->snapshotForClient(true));
    }

    public function refresh(Request $request, MarketRatesService $market): JsonResponse
    {
        // Do not override statusLabel — freshness must reflect provider publication, not HTTP success.
        return response()->json($market->refreshAll(true));
    }
}
