export type Condition = 'new' | 'refurbished' | 'used';
export type Availability = 'in_stock' | 'out_of_stock' | 'unknown';
export type DataStatus = 'confirmed' | 'provider_reported' | 'calculated' | 'estimated' | 'unknown';

export interface Variant { id: string; sku: string; mpn?: string; attributes: Record<string, string> }
export interface Product {
  id: string; brand: string; name: string; categoryId: string; modelNumber: string; aliases: string[];
  generation?: string; successorId?: string | null; releaseDate?: string; specs: Record<string, string>;
  companyTickers: string[]; variants: Variant[];
}
export interface Category { id: string; name: string; hsCode?: string }
export interface Retailer { id: string; name: string; country: string; currency: string; domain: string; isMarketplace: boolean }
export interface Seller { id: string; retailerId: string; name: string; trust: 'verified' | 'unknown' | 'flagged' }
export interface Offer {
  id: string; variantId: string; productId: string; retailerId: string; sellerId: string | null; country: string; currency: string;
  listedPrice: string; originalPrice: string | null; condition: Condition; availability: Availability; lastCheckedAt: string;
  shipping: { amount: string | null; currency: string; destination: string; assumption: string };
  shipsInternational: boolean; intlShipping: { amount: string | null; currency: string } | null;
  warranty: string | null; returns: string | null; matchConfidence: number; matchNote: string | null;
  sourceUrl: string; provider: string; ingestedAt: string;
}
export interface Observation { variantId: string; retailerId: string; condition: Condition; observedAt: string; price: string; currency: string; stock: string; source: string }
export interface UsedListing {
  id: string; variantId: string; condition: 'poor' | 'fair' | 'good' | 'like_new'; ageMonths: number; kind: 'active_asking' | 'completed_sale';
  price: string; currency: string; country: string; observedAt: string; accessories: boolean; box: boolean; source: string; url: string;
}
export interface DutyRule { destination: string; categoryId: string; dutyRate: string; taxName: string; taxRate: string | null; handlingFee: string | null; feeCurrency: string; source: string; effectiveDate: string }
export interface Company { ticker: string; name: string; exchange: string; currency: string; categories: string[] }
export interface Country { code: string; name: string; currency: string; supported: boolean }
export interface FxRates { base: string; provider: string; rateType: string; observedAt: string; rates: Record<string, string> }

export interface Catalog {
  isDemo: boolean; asOf: string; countries: Country[]; currencies: { code: string; places: number }[]; fxRates: FxRates;
  categories: Category[]; retailers: Retailer[]; sellers: Seller[]; products: Product[]; offers: Offer[];
  priceHistory: Observation[]; usedListings: UsedListing[]; dutyRules: DutyRule[]; companies: Company[];
}
