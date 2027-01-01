import { calculateFoodImpact } from './impactCalculator';

/**
 * Generates and downloads a PNG Digital Impact Certificate using HTML5 Canvas
 * based strictly on verified completed delivery records.
 */
export function downloadImpactCertificate({
  organizationName = 'Partner Organization',
  roleLabel = 'Food Rescue Partner',
  completedBatches = 0,
  totalUnits = 0,
  unitLabel = 'units',
  certificateId = null,
}) {
  if (typeof document === 'undefined') return false;

  const impact = calculateFoodImpact(totalUnits, unitLabel);
  const certId =
    certificateId ||
    `FC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
  const issuedDate = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const width = 1200;
  const height = 820;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Outer civic green border
  ctx.strokeStyle = '#06571a';
  ctx.lineWidth = 18;
  ctx.strokeRect(26, 26, width - 52, height - 52);

  // Inner saffron accent border
  ctx.strokeStyle = '#fe7801';
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 52, width - 104, height - 104);

  // Header brand
  ctx.textAlign = 'center';
  ctx.fillStyle = '#06571a';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('FOODCIRCLE', width / 2, 128);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText('SURPLUS FOOD RESCUE & NGO COORDINATION NETWORK', width / 2, 158);

  // Title
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 48px Georgia, serif';
  ctx.fillText('Certificate of Verified Impact', width / 2, 240);

  ctx.fillStyle = '#475569';
  ctx.font = '400 20px Inter, sans-serif';
  ctx.fillText('This certifies that', width / 2, 298);

  // Organization name
  ctx.fillStyle = '#06571a';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(String(organizationName).slice(0, 44), width / 2, 360);

  // Underline
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(260, 382);
  ctx.lineTo(width - 260, 382);
  ctx.stroke();

  ctx.fillStyle = '#475569';
  ctx.font = '500 18px Inter, sans-serif';
  ctx.fillText(`${roleLabel} • Based on verified QR-confirmed delivery records`, width / 2, 418);

  // Stat cards
  const stats = [
    { label: 'Verified Batches', value: String(completedBatches) },
    { label: 'Est. Meals Rescued*', value: impact.estimatedMeals.toLocaleString() },
    { label: 'Est. Weight Saved*', value: `${impact.estimatedKg.toLocaleString()} kg` },
    { label: 'Est. CO₂e Avoided*', value: `${impact.estimatedCo2Kg.toLocaleString()} kg` },
  ];

  const cardW = 228;
  const gap = 22;
  const startX = (width - (cardW * 4 + gap * 3)) / 2;
  stats.forEach((stat, idx) => {
    const x = startX + idx * (cardW + gap);
    const y = 472;
    ctx.fillStyle = '#e8f5e9';
    ctx.fillRect(x, y, cardW, 128);
    ctx.strokeStyle = '#c8e6c9';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, cardW, 128);

    ctx.fillStyle = '#06571a';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText(stat.value, x + cardW / 2, y + 64);

    ctx.fillStyle = '#334155';
    ctx.font = '600 14px Inter, sans-serif';
    ctx.fillText(stat.label, x + cardW / 2, y + 98);
  });

  // Footer meta
  ctx.fillStyle = '#0f172a';
  ctx.font = '600 16px Inter, sans-serif';
  ctx.fillText(`Certificate ID: ${certId}   •   Issued: ${issuedDate}`, width / 2, 668);

  ctx.fillStyle = '#64748b';
  ctx.font = '400 13px Inter, sans-serif';
  ctx.fillText(
    '*Environmental and meal counts are approximate estimates (0.45 kg/serving, 2.5 kg CO₂e/kg food).',
    width / 2,
    706
  );
  ctx.fillText(
    'Verified delivery count reflects QR-confirmed records in FoodCircle. Not a certified carbon-offset instrument.',
    width / 2,
    728
  );

  // Trigger download
  const link = document.createElement('a');
  link.download = `foodcircle-impact-certificate-${certId}.png`;
  link.href = canvas.toDataURL('image/png');
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}

export default downloadImpactCertificate;
