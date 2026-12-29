/**
 * Traduit les erreurs de l'API (base Neon / stockage R2) en messages lisibles
 * pour l'admin. Nom de fichier conservé pour ne pas modifier les imports.
 */
export function describeSupabaseError(error: any): string {
  const msg: string = error?.message || error?.error_description || error?.toString?.() || 'Erreur inconnue';

  if (/unauthorized|non autoris/i.test(msg)) {
    return "Session expirée. Reconnecte-toi à l'admin.";
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Connexion au serveur impossible (réseau). Réessaie dans un instant.';
  }
  if (/violates foreign key|foreign key constraint/i.test(msg)) {
    return "Référence invalide : la catégorie ou la taille sélectionnée n'existe plus.";
  }
  if (/duplicate key|unique constraint/i.test(msg)) {
    return 'Cette valeur existe déjà (doublon détecté).';
  }
  if (/trop volumineuse|too large/i.test(msg)) {
    return 'Image trop volumineuse. Choisis un fichier plus léger.';
  }
  return msg;
}
