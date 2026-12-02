export function normalizeTransfersResponse(response) {
  if (!response || !Array.isArray(response.transfers)) return response;
  return {
    ...response,
    transfers: response.transfers.map(item => ({
      ...item,
      photoUrl: item.playerPhotoUrl ?? null
    }))
  };
}
