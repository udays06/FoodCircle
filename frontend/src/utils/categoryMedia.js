/**
 * Returns the authentic uploaded photo when available, otherwise falls back to
 * an illustrative local category photograph (transparently flagged so users know).
 */
export function getDonationMedia(donation) {
  if (donation?.imageUrl) {
    return {
      src: donation.imageUrl,
      isIllustrative: false,
      label: 'Donor photo (reference only)',
    };
  }

  const cat = String(donation?.category || donation?.foodCategory || '').toLowerCase();
  if (cat.includes('produce') || cat.includes('bakery') || cat.includes('bread') || cat.includes('fruit')) {
    return {
      src: '/images/cat-produce-bakery.jpg',
      isIllustrative: true,
      label: 'Illustrative category photo',
    };
  }

  return {
    src: '/images/cat-cooked-meals.jpg',
    isIllustrative: true,
    label: 'Illustrative category photo',
  };
}
