export function isDailyQuotaExhausted(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('perday') ||
    m.includes('requests per day') ||
    m.includes('free_tier_requests') ||
    /retrydelay["':\s]+\d{4,}s/i.test(message)
  );
}

export function isRateLimitError(message: string): boolean {
  return message.includes('429') || message.includes('RESOURCE_EXHAUSTED');
}

export function isTimeoutOrAbortError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes('operation was aborted') ||
    m.includes('aborterror') ||
    m.includes('timed out') ||
    m.includes('etimedout') ||
    m.includes('deadline_exceeded') ||
    m.includes('deadline expired') ||
    m.includes('504') ||
    m.includes('408')
  );
}

export function isTransientGeminiError(message: string): boolean {
  if (isDailyQuotaExhausted(message)) {
    return false;
  }
  return (
    message.includes('503') ||
    message.includes('429') ||
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('UNAVAILABLE') ||
    message.includes('high demand') ||
    isTimeoutOrAbortError(message)
  );
}

export function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (isTimeoutOrAbortError(raw)) {
    return {
      status: 500,
      message:
        'Le délai de réponse du service IA a expiré. Réessayez dans un instant ou exécutez sur une facture ciblée.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message:
        'Le service IA est momentanément saturé (503). Veuillez réessayer dans quelques secondes.',
    };
  }
  if (isRateLimitError(raw)) {
    if (isDailyQuotaExhausted(raw)) {
      return {
        status: 429,
        message:
          'Quota journalier gratuit Gemini atteint (20 requêtes/jour). Ajoutez ou sélectionnez une clé API avec facturation dans Settings > Secrets pour continuer sans limite.',
      };
    }
    return {
      status: 429,
      message:
        'Quota IA temporairement atteint (429). Patientez quelques secondes ou utilisez une clé avec facturation dans Settings > Secrets.',
    };
  }
  if (raw.includes('403') || raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'Clé API Gemini invalide ou non autorisée. Vérifiez GEMINI_API_KEY dans Settings > Secrets.',
    };
  }
  return { status: 500, message: raw || 'Erreur serveur lors de l’appel IA.' };
}
