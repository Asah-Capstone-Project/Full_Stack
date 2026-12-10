export const PREDICTION_UPDATED_EVENT = 'bananettes:prediction-updated';

export function dispatchPredictionUpdated(detail = null) {
  if (typeof window === 'undefined') {
    return;
  }

  window.dispatchEvent(
    new CustomEvent(PREDICTION_UPDATED_EVENT, { detail }),
  );
}
