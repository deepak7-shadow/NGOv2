import type { NgoRequirement, RedistributionRecommendation } from '../types/coordination';

const URGENCY_SCORE: Record<string, number> = {
  Critical: 100,
  High: 85,
  Medium: 60,
  Low: 35,
};

/**
 * Deterministic Smart Resource Redistribution scoring algorithm:
 * - Resource compatibility: 35%
 * - Urgency: 25%
 * - Location suitability: 20%
 * - Deadline suitability: 10%
 * - Remaining need: 10%
 */
export function rankAlternativeRequirements(
  source: NgoRequirement,
  candidates: NgoRequirement[],
  excessQuantity: number
): RedistributionRecommendation[] {
  return candidates
    .filter((c) => c.id !== source.id && c.required_quantity - c.committed_quantity > 0)
    .map((candidate) => {
      const remainingNeed = Math.max(0, candidate.required_quantity - candidate.committed_quantity);

      const srcName = source.resource_name.toLowerCase();
      const candName = candidate.resource_name.toLowerCase();
      const resourceScore =
        srcName === candName
          ? 100
          : srcName.includes(candName) || candName.includes(srcName)
            ? 85
            : source.category === candidate.category
              ? 70
              : 20;

      const urgencyScore = URGENCY_SCORE[candidate.urgency] ?? 50;

      const srcLoc = source.location.toLowerCase();
      const candLoc = candidate.location.toLowerCase();
      const locationScore =
        srcLoc === candLoc
          ? 100
          : srcLoc.split(',')[0].trim() === candLoc.split(',')[0].trim()
            ? 85
            : 45;

      const daysLeft = Math.max(
        0,
        Math.ceil((new Date(candidate.required_by).getTime() - Date.now()) / 86400000)
      );
      const deadlineScore = daysLeft <= 7 ? 100 : daysLeft <= 21 ? 80 : 60;
      const needScore = Math.round(Math.min(1, remainingNeed / Math.max(1, excessQuantity)) * 100);

      const matchScore = Number(
        (
          resourceScore * 0.35 +
          urgencyScore * 0.25 +
          locationScore * 0.2 +
          deadlineScore * 0.1 +
          needScore * 0.1
        ).toFixed(2)
      );

      return {
        requirement: candidate,
        remaining_needed: remainingNeed,
        recommended_quantity: Math.min(excessQuantity, remainingNeed),
        match_score: matchScore,
        explanation: `${candidate.ngos?.organization_name ?? 'Verified NGO'} needs ${remainingNeed} ${candidate.resource_name} (${candidate.urgency} urgency, ${candidate.location}). Resource ${resourceScore}% · Urgency ${urgencyScore}% · Location ${locationScore}%.`,
      };
    })
    .sort((a, b) => b.match_score - a.match_score);
}
