/**
 * Rule-based food category, storage guidance, and allergen hint suggester.
 * Uses donor-entered text and optional uploaded image filename.
 *
 * IMPORTANT: Always requires manual donor confirmation. Does NOT certify food safety.
 */

const CATEGORY_RULES = [
  {
    category: 'Bakery & Bread',
    keywords: ['bread', 'loaf', 'loaves', 'bun', 'roll', 'croissant', 'pastry', 'pastries', 'cake', 'muffin', 'bakery', 'baguette', 'toast', 'cookie', 'biscuit'],
    storageTip: 'Store in dry, breathable kraft sleeves or crates away from direct heat.',
    allergenHint: 'Commonly contains wheat (gluten), sesame, milk, or eggs.',
  },
  {
    category: 'Fresh Produce',
    keywords: ['apple', 'banana', 'tomato', 'spinach', 'fruit', 'vegetable', 'veggie', 'produce', 'carrot', 'onion', 'potato', 'salad', 'greens', 'mango', 'orange', 'leafy'],
    storageTip: 'Keep cool (8–18°C) in ventilated crates; protect leafy greens from heat.',
    allergenHint: 'Generally allergen-free; confirm wash status and cross-contact.',
  },
  {
    category: 'Dairy & Beverages',
    keywords: ['milk', 'yogurt', 'curd', 'paneer', 'cheese', 'butter', 'dairy', 'juice', 'beverage', 'drink', 'smoothie', 'lassi', 'cream', 'buttermilk'],
    storageTip: 'Maintain cold chain below 5°C until delivery and distribution.',
    allergenHint: 'Contains milk / dairy (verify lactose or soy sensitivity).',
  },
  {
    category: 'Packaged Dry Goods',
    keywords: ['rice bag', 'lentil', 'dal pack', 'canned', 'pasta', 'flour', 'cereal', 'dry', 'packet', 'sealed pack', 'biscuits', 'oats', 'grain', 'pulses'],
    storageTip: 'Keep sealed in a cool, dry location off the floor.',
    allergenHint: 'Check original manufacturer packaging labels for allergens.',
  },
  {
    category: 'Cooked Meals',
    keywords: ['pulao', 'biryani', 'curry', 'dal', 'rice', 'meal', 'lunch', 'dinner', 'breakfast', 'tray', 'cooked', 'stew', 'soup', 'roti', 'chapati', 'sabzi', 'pasta'],
    storageTip: 'Keep hot food above 60°C in insulated carriers or chill rapidly below 5°C.',
    allergenHint: 'Check recipe for dairy (ghee/butter), nuts, gluten, soy, or spices.',
  },
];

export function suggestFoodCategory({ title = '', description = '', fileName = '' } = {}) {
  const haystack = `${title} ${description} ${fileName}`.toLowerCase().trim();
  if (!haystack) {
    return null;
  }

  let best = null;
  let bestScore = 0;

  for (const rule of CATEGORY_RULES) {
    let score = 0;
    const matchedKeywords = [];
    for (const kw of rule.keywords) {
      if (haystack.includes(kw)) {
        score += kw.includes(' ') ? 2 : 1;
        matchedKeywords.push(kw);
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = {
        suggestedCategory: rule.category,
        storageTip: rule.storageTip,
        allergenHint: rule.allergenHint,
        matchedKeywords,
        confidence: score >= 3 ? 'High' : score >= 2 ? 'Medium' : 'Low',
        requiresManualConfirmation: true,
      };
    }
  }

  return best;
}

export default suggestFoodCategory;
