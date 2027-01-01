import React, { useState, useMemo } from 'react';
import { Card, Input, Select, Badge } from './ui';
import { calculateFoodImpact } from '../utils/impactCalculator';

export function ImpactCalculator({ initialQuantity = 100, initialUnit = 'servings' }) {
  const [quantity, setQuantity] = useState(String(initialQuantity));
  const [unit, setUnit] = useState(initialUnit);

  const impact = useMemo(
    () => calculateFoodImpact(quantity, unit),
    [quantity, unit]
  );

  return (
    <Card
      title="Food Waste &amp; Environmental Impact Calculator"
      subtitle="Estimate how much surplus food, freshwater, and greenhouse gas emissions a rescue batch can save."
      badge={<Badge tone="terracotta">Estimate Only</Badge>}
    >
      <div className="form-grid-2" style={{ marginBottom: '0.5rem' }}>
        <Input
          id="impact-qty"
          type="number"
          min={1}
          max={100000}
          label="Surplus Quantity"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
        />
        <Select
          id="impact-unit"
          label="Unit"
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          options={[
            { value: 'servings', label: 'Servings (~0.45 kg each)' },
            { value: 'kg', label: 'Kilograms (1.0 kg each)' },
            { value: 'loaves', label: 'Bakery Loaves (~0.45 kg each)' },
            { value: 'boxes', label: 'Produce Boxes (~2.5 kg each)' },
            { value: 'liters', label: 'Liters (~1.0 kg each)' },
            { value: 'packs', label: 'Retail Packs (~0.5 kg each)' },
          ]}
        />
      </div>

      <div className="fc-impact-grid">
        <div className="fc-impact-tile">
          <div className="fc-impact-value">{impact.estimatedMeals.toLocaleString()}</div>
          <div className="fc-impact-label">Estimated meals rescued</div>
        </div>
        <div className="fc-impact-tile">
          <div className="fc-impact-value">{impact.estimatedKg.toLocaleString()} kg</div>
          <div className="fc-impact-label">Estimated food weight saved</div>
        </div>
        <div className="fc-impact-tile">
          <div className="fc-impact-value">{impact.estimatedCo2Kg.toLocaleString()} kg</div>
          <div className="fc-impact-label">Estimated CO₂e avoided</div>
        </div>
        <div className="fc-impact-tile">
          <div className="fc-impact-value">{impact.estimatedWaterLiters.toLocaleString()} L</div>
          <div className="fc-impact-label">Estimated water saved</div>
        </div>
      </div>

      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.9rem', lineHeight: 1.5 }}>
        <strong>Assumptions:</strong> 0.45 kg/serving, 2.5 kg CO₂e avoided per kg of food waste prevented (≈ {impact.equivalentCarKm.toLocaleString()} km of average passenger car travel), and ~1,000 L embedded water per kg food. These figures are planning estimates, not certified carbon offsets.
      </p>
    </Card>
  );
}

export default ImpactCalculator;
