import { api } from './client';

export function fetchMarketRates() {
  return api('/api/oday/mobile/market-rates');
}

export function refreshMarketRates() {
  return api('/api/oday/mobile/market-rates/refresh', { method: 'POST' });
}