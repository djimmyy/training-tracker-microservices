import { useEffect, useId, useRef, useState } from "react";
import { Search, X, Plus, Info } from "lucide-react";
import { api } from "../api";
import { cacheExerciseImage } from "../hooks/useExerciseImages";
import type { CatalogExercise, CatalogFilters } from "../types";

interface ExercisePickerDialogProps {
  open: boolean;
  onClose: () => void;
  onSelect: (exercise: CatalogExercise) => void;
}

export function ExercisePickerDialog({ open, onClose, onSelect }: ExercisePickerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  const [search, setSearch] = useState("");
  const [muscle, setMuscle] = useState("");
  const [category, setCategory] = useState("");
  const [filters, setFilters] = useState<CatalogFilters | null>(null);
  const [items, setItems] = useState<CatalogExercise[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Open / close native modal dialog cleanly
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Fallback light-dismiss for browsers without native closedby="any" (e.g. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  // Load filter options once when opened
  useEffect(() => {
    if (!open || filters) return;
    api.getFilters().then(setFilters).catch(() => {});
  }, [open, filters]);

  // Search catalog with light debounce
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      setLoading(true);
      api
        .searchExercises({
          search: search || undefined,
          muscle: muscle || undefined,
          category: category || undefined,
          limit: 30,
        })
        .then((res) => {
          setItems(res.items);
          setTotal(res.total);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [open, search, muscle, category]);

  function handleDialogClose() {
    setSearch("");
    setMuscle("");
    setCategory("");
    setExpandedId(null);
    onClose();
  }

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={handleDialogClose}
      className="m-auto w-[min(94vw,46rem)] h-[min(85vh,42rem)] overflow-hidden rounded-2xl border border-sand-200 bg-sand-50 p-0 text-forest-950 shadow-xl open:flex open:flex-col"
    >
      <div className="shrink-0 flex items-center justify-between border-b border-sand-200 bg-white px-6 py-4">
        <div>
          <h1 id={titleId} className="text-lg font-semibold text-forest-950">
            Catalogue d&apos;exercices
          </h1>
          <p className="text-xs text-stone-500">
            {total} exercice{total > 1 ? "s" : ""} disponible{total > 1 ? "s" : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Fermer le catalogue"
          className="rounded-lg p-1.5 text-stone-500 hover:bg-sand-100 hover:text-forest-950 cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="shrink-0 border-b border-sand-200 bg-white px-6 py-3.5 space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="search"
            autoFocus
            enterKeyHint="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un exercice (ex: Squat, Bench Press, Pullup...)"
            className="w-full rounded-xl border border-sand-300 bg-sand-50/70 py-2 pl-10 pr-3.5 text-sm text-forest-950 placeholder:text-stone-400 focus:border-forest-700 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <select
            aria-label="Filtrer par muscle"
            value={muscle}
            onChange={(e) => setMuscle(e.target.value)}
            className="rounded-xl border border-sand-300 bg-sand-50/70 px-3 py-2 text-xs text-forest-950 focus:border-forest-700 focus:bg-white focus:outline-none"
          >
            <option value="">Tous les muscles</option>
            {filters?.muscles.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrer par catégorie"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-xl border border-sand-300 bg-sand-50/70 px-3 py-2 text-xs text-forest-950 focus:border-forest-700 focus:bg-white focus:outline-none"
          >
            <option value="">Toutes les catégories</option>
            {filters?.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2.5">
        {loading && items.length === 0 ? (
          <p className="py-12 text-center text-sm text-stone-500">Recherche en cours...</p>
        ) : items.length === 0 ? (
          <p className="py-12 text-center text-sm text-stone-500">
            Aucun exercice ne correspond à ces filtres.
          </p>
        ) : (
          items.map((ex) => {
            const isExpanded = expandedId === ex.id;
            return (
              <div
                key={ex.id}
                className="rounded-xl border border-sand-200 bg-white p-3.5 transition hover:border-forest-600/40"
              >
                <div className="flex items-center gap-3.5">
                  {ex.imageUrls[0] ? (
                    <img
                      src={ex.imageUrls[0]}
                      alt={ex.name}
                      loading="lazy"
                      className="h-14 w-14 shrink-0 rounded-lg border border-sand-200 bg-sand-100 object-cover"
                    />
                  ) : (
                    <div className="h-14 w-14 shrink-0 rounded-lg border border-sand-200 bg-sand-100" />
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-forest-950">{ex.name}</p>
                    <div className="mt-1 flex flex-wrap gap-1.5">
                      {ex.primaryMuscles.map((m) => (
                        <span
                          key={m}
                          className="rounded-md bg-sage-50 px-2 py-0.5 text-[11px] font-medium text-forest-700 capitalize"
                        >
                          {m}
                        </span>
                      ))}
                      {ex.equipment && (
                        <span className="rounded-md bg-sand-100 px-2 py-0.5 text-[11px] text-stone-600 capitalize">
                          {ex.equipment}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {ex.instructions.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : ex.id)}
                        aria-label={`Instructions pour ${ex.name}`}
                        className="rounded-lg border border-sand-200 p-2 text-stone-500 hover:bg-sand-100 hover:text-forest-950 cursor-pointer"
                      >
                        <Info className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        cacheExerciseImage(ex.id, ex.imageUrls[0]);
                        onSelect(ex);
                        dialogRef.current?.close();
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-forest-700 px-3 py-2 text-xs font-medium text-white hover:bg-forest-800 cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Ajouter
                    </button>
                  </div>
                </div>

                {isExpanded && ex.instructions.length > 0 && (
                  <ol className="mt-3 space-y-1 border-t border-sand-100 pt-3 pl-4 text-xs text-stone-600 list-decimal">
                    {ex.instructions.slice(0, 4).map((step, idx) => (
                      <li key={idx}>{step}</li>
                    ))}
                  </ol>
                )}
              </div>
            );
          })
        )}
      </div>
    </dialog>
  );
}
