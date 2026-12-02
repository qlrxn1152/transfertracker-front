// Keep the UI contract stable across the old and refactored backend releases.
export function normalizeTransfer(item) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return item;
  return { ...item, photoUrl: item.playerPhotoUrl ?? item.photoUrl ?? null };
}

export function normalizeTransferList(response) {
  if (!response || !Array.isArray(response.transfers)) return response;
  return { ...response, transfers: response.transfers.map(normalizeTransfer) };
}

export function normalizePlayerTransferHistory(response) {
  if (!response || typeof response !== 'object' || Array.isArray(response)) return response;
  const items = response.transfers ?? response.playerTransfers;
  if (!Array.isArray(items)) return response;
  return { ...response, playerTransfers: items.map(normalizeTransfer) };
}

// Only a missing route/resource permits the legacy read fallback.
// Never retry authentication, network, cancellation or server errors.
export async function fetchPlayerTransferHistory(getJson, playerId, signal) {
  const id = encodeURIComponent(playerId);
  try {
    return await getJson(`/api/transfers/player/${id}`, signal);
  } catch (error) {
    if (error?.status !== 404 || signal?.aborted) throw error;
    return getJson(`/api/players/${id}/transfers`, signal);
  }
}
