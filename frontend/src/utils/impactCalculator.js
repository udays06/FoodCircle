/**
 * Transparent Food Waste & Environmental Impact Estimator.
 *
 * All environmental outputs are clearly labeled ESTIMATES using documented
 * planning factors (not laboratory or certified carbon-credit measurements):
 *   - 1 serving ≈ 0.45 kg edible food
 *   - 1 kg food waste avoided ≈ 2.5 kg CO2e prevented (landfill methane + supply chain avg)
 *   - 1 kg food waste avoided ≈ 1,000 L embedded freshwater saved
 *   - 1 kg CO2e ≈ 4.0 km average passenger car travel
 */

export const IMPACT_ASSUMPTIONS = {
  kgPerUnit: {
    kg: 1.0,
    servings: 0.45,
    loaves: 0.45,
    boxes: 2.5,
    liters: 1.0,
    packs: 0.5,
  },
  kgPerMeal: 0.45,
  co2KgPerKgFood: 2.5,
  waterLitersPerKgFood: 1000,
  carKmPerKgCo2: 4.0,
};

export function calculateFoodImpact(quantity, unit = 'servings') {
  const numericQty = Math.max(0, Number(quantity) || 0);
  const normalizedUnit = String(unit || 'servings').trim().toLowerCase();
  const kgFactor = IMPACT_ASSUMPTIONS.kgPerUnit[normalizedUnit] ?? IMPACT_ASSUMPTIONS.kgPerUnit.servings;

  const estimatedKg = Number((numericQty * kgFactor).toFixed(1));
  const estimatedMeals = Math.round(estimatedKg / IMPACT_ASSUMPTIONS.kgPerMeal);
  const estimatedCo2Kg = Number((estimatedKg * IMPACT_ASSUMPTIONS.co2KgPerKgFood).toFixed(1));
  const estimatedWaterLiters = Math.round(estimatedKg * IMPACT_ASSUMPTIONS.waterLitersPerKgFood);
  const equivalentCarKm = Number((estimatedCo2Kg * IMPACT_ASSUMPTIONS.carKmPerKgCo2).toFixed(1));

  return {
    quantity: numericQty,
    unit: normalizedUnit,
    estimatedKg,
    estimatedMeals,
    estimatedCo2Kg,
    estimatedWaterLiters,
    equivalentCarKm,
    isEstimate: true,
    note: 'Approximate estimates based on standard food-rescue conversion factors.',
  };
}

export default calculateFoodImpact;
