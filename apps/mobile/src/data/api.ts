import type { Company, Condition, Country, FxRates, Observation, Offer, Product, Retailer, Seller, Category } from '../engine/types';
import type { LandedCost, Period, RankedOffer, SearchHit, Series, SortKey, Valuation, ValuationInput } from '../engine/core';

export type ProviderStatus = { category: string; label: string; status: 'LIVE' | 'DEMO' | 'PENDING' | 'IMPLEMENTED' | 'CONFIGURED' };

export interface Meta {
  isDemo: boolean; asOf: string; countries: Country[]; currencies: string[]; fx: FxRates & { isLive: boolean };
  providers: ProviderStatus[]; categories: Category[]; retailers: Retailer[]; sellers: Seller[];
}
export interface BrowseFilters {
  q?: string; categoryId?: string; country?: string; retailerId?: string; condition?: Condition | 'any';
  minPrice?: string; maxPrice?: string; availability?: 'in_stock' | 'any'; attribute?: string;
  sort?: 'relevance' | 'price_asc' | 'price_desc' | 'name';
}
export interface BrowseItem { product: Product; fromPrice: string | null; fromCurrency: string; offerCount: number; countries: string[]; matchKind?: string; variantId?: string | null }
export interface OffersResult { groups: Record<Condition, RankedOffer[]>; coveredCountries: string[]; unsupportedNote: string | null }
export interface HistoryResult { available: Record<Period, boolean>; series: Series | null; scope: 'retailer-specific' }
export interface Analysis {
  engine: string; llmProvider: string | null; dataVersion: string; generatedAt: string;
  facts: { text: string; citations: string[]; kind: string }[]; interpretation: string[];
  guidance: 'buy_now_reasonable' | 'consider_waiting' | 'compare'; confidence: string; assumptions: string[]; warnings: string[]; risks: string[];
}
export type UrlScanResult =
  | { status: 'matched'; productId: string; variantId: string; offerId: string; confidence: number; method: string }
  | { status: 'unsupported_retailer' | 'not_found' | 'invalid'; message: string; host?: string };
export interface ImageScanResult { status: 'provider_pending' | 'invalid'; message: string; candidates: { productId: string; label: string; confidence: number }[] }
export interface RedirectResult { url: string; clickId: string; affiliate: boolean; warnings: string[] }

export interface PricexApi {
  readonly mode: 'demo' | 'http';
  meta(): Promise<Meta>;
  browse(f: BrowseFilters, display: string): Promise<{ items: BrowseItem[]; total: number }>;
  search(q: string): Promise<SearchHit[]>;
  product(id: string): Promise<Product | null>;
  offers(productId: string, variantId: string, display: string, destination: string, sort: SortKey): Promise<OffersResult>;
  landedCost(offerId: string, destination: string, display: string): Promise<LandedCost>;
  history(variantId: string, retailerId: string, period: Period): Promise<HistoryResult>;
  historyRetailers(variantId: string): Promise<Retailer[]>;
  analysis(productId: string, display: string): Promise<Analysis>;
  valuation(input: ValuationInput): Promise<Valuation>;
  scanUrl(url: string): Promise<UrlScanResult>;
  scanImage(file: { uri: string; mimeType?: string | null; fileSize?: number | null; width: number; height: number }): Promise<ImageScanResult>;
  companies(categoryIds?: string[]): Promise<(Company & { quote: null; quoteStatus: string })[]>;
  redirect(offerId: string): Promise<RedirectResult>;
  latestPrice(variantId: string, display: string): Promise<{ offer: Offer; converted: string } | null>;
  observationsCount(): Promise<number>;
}

export class ApiError extends Error {
  constructor(public code: string, message: string, public requestId?: string) { super(message); }
}
export type { Observation };
