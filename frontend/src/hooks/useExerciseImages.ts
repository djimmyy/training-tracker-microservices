import { useEffect, useState } from "react";
import { api } from "../api";

// Cache partagé en mémoire pour éviter de re-télécharger les mêmes fiches d'exercices
const imageCache = new Map<string, string>();

export function cacheExerciseImage(exerciseId: string, url?: string) {
  if (url) imageCache.set(exerciseId, url);
}

export function useExerciseImages(exerciseIds: string[]): Record<string, string> {
  const key = [...new Set(exerciseIds)].sort().join(",");
  const [images, setImages] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const id of exerciseIds) {
      const cached = imageCache.get(id);
      if (cached) initial[id] = cached;
    }
    return initial;
  });

  useEffect(() => {
    const uniqueIds = key ? key.split(",") : [];
    const missing = uniqueIds.filter((id) => !imageCache.has(id));

    // Synchronise ce qui est déjà en cache
    setImages((prev) => {
      const next = { ...prev };
      let changed = false;
      for (const id of uniqueIds) {
        const cached = imageCache.get(id);
        if (cached && next[id] !== cached) {
          next[id] = cached;
          changed = true;
        }
      }
      return changed ? next : prev;
    });

    if (missing.length === 0) return;

    let cancelled = false;
    Promise.all(
      missing.map(async (id) => {
        try {
          const ex = await api.getExercise(id);
          const url = ex.imageUrls[0];
          if (url) imageCache.set(id, url);
          return [id, url] as const;
        } catch {
          return [id, undefined] as const;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      setImages((prev) => {
        const next = { ...prev };
        for (const [id, url] of entries) {
          if (url) next[id] = url;
        }
        return next;
      });
    });

    return () => {
      cancelled = true;
    };
  }, [key]);

  return images;
}
