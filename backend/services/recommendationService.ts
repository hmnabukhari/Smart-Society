export interface CandidateVendor {
  _id: string;
  businessName: string;
  description: string;
  categoryId: string;
  categoryName: string;
  contactPhone: string;
  contactEmail: string;
  basePrice: number;
  priceUnit: string;
  availability: {
    isAvailable: boolean;
    days: string[];
    startHour: string;
    endHour: string;
  };
  averageRating: number;
  totalReviews: number;
  completedJobs: number;
  isActive: boolean;
}

export interface RankedVendor extends CandidateVendor {
  recommendationScore: number;
  scoreBreakdown: {
    availabilityScore: number;
    ratingScore: number;
    experienceScore: number;
    priceScore: number;
    categoryMatchScore: number;
  };
  matchReason: string;
}

/**
 * Transparent, deterministic weighted vendor recommendation algorithm.
 * Weights (sum = 100):
 *  - Category alignment: 25 pts
 *  - Availability:       25 pts
 *  - Customer rating:    25 pts
 *  - Completed jobs:     15 pts
 *  - Price value:        10 pts
 */
export function rankVendors(
  vendors: CandidateVendor[],
  targetCategoryId?: string
): RankedVendor[] {
  const activeVendors = vendors.filter((v) => v.isActive);
  if (activeVendors.length === 0) return [];

  const maxJobs = Math.max(...activeVendors.map((v) => v.completedJobs), 1);
  const prices = activeVendors.map((v) => v.basePrice);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const priceSpan = Math.max(maxPrice - minPrice, 1);

  return activeVendors
    .map((vendor) => {
      const categoryMatchScore =
        !targetCategoryId || vendor.categoryId === targetCategoryId ? 25 : 0;
      const availabilityScore = vendor.availability?.isAvailable ? 25 : 0;
      const ratingScore = Number(((Math.min(vendor.averageRating, 5) / 5) * 25).toFixed(1));
      const experienceScore = Number(((vendor.completedJobs / maxJobs) * 15).toFixed(1));
      const priceScore =
        maxPrice === minPrice
          ? 10
          : Number((((maxPrice - vendor.basePrice) / priceSpan) * 10).toFixed(1));

      const recommendationScore = Number(
        (
          categoryMatchScore +
          availabilityScore +
          ratingScore +
          experienceScore +
          priceScore
        ).toFixed(1)
      );

      const reasons: string[] = [];
      if (categoryMatchScore > 0 && targetCategoryId) reasons.push('Matches requested category');
      if (availabilityScore > 0) reasons.push('Currently available');
      if (vendor.averageRating >= 4.5) reasons.push(`Top-rated (${vendor.averageRating.toFixed(1)}★)`);
      if (vendor.completedJobs >= 10) reasons.push(`${vendor.completedJobs} completed jobs`);

      return {
        ...vendor,
        recommendationScore,
        scoreBreakdown: {
          availabilityScore,
          ratingScore,
          experienceScore,
          priceScore,
          categoryMatchScore,
        },
        matchReason: reasons.length > 0 ? reasons.join(' · ') : 'Active verified community vendor',
      };
    })
    .sort((a, b) => b.recommendationScore - a.recommendationScore);
}
