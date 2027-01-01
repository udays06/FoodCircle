const FAV_KEY = 'foodcircle_favourites';

export function getFavouriteIds() {
  try {
    const raw = localStorage.getItem(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavouriteId(id, currentList = null) {
  const list = Array.isArray(currentList) ? [...currentList] : getFavouriteIds();
  const idx = list.indexOf(id);
  const next = idx >= 0 ? list.filter((item) => item !== id) : [id, ...list];
  try {
    localStorage.setItem(FAV_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}
