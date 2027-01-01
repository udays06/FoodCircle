/**
 * Offline-friendly draft persistence for multi-field donor forms.
 */
const DRAFT_PREFIX = 'foodcircle_draft_';

export function saveDraft(key, value) {
  try {
    localStorage.setItem(
      `${DRAFT_PREFIX}${key}`,
      JSON.stringify({ savedAt: Date.now(), data: value })
    );
    return true;
  } catch {
    return false;
  }
}

export function loadDraft(key) {
  try {
    const raw = localStorage.getItem(`${DRAFT_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function clearDraft(key) {
  try {
    localStorage.removeItem(`${DRAFT_PREFIX}${key}`);
  } catch {
    // ignore
  }
}
