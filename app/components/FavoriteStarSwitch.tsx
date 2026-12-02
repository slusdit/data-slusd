"use client";
import { SessionUser } from "@/auth";
import { Star } from "lucide-react";
import { toggleFavorite } from "@/lib/userFunctions";
import { toast } from "sonner";
import { useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

const FavoriteStarSwitch = ({
  queryId,
  user,
}: {
  queryId: string;
  user: SessionUser;
}) => {
  const [isFavorite, setIsFavorite] = useState(
    user.favorites.some((q) => q.id === queryId)
  );

  async function handleToggleFavorite() {
    const previous = isFavorite;
    const next = !isFavorite;
    setIsFavorite(next); // optimistic update

    // Await the same promise the toast tracks, so a failure actually rolls back.
    const promise = toggleFavorite(user, queryId);
    toast.promise(promise, {
      loading: "Updating favorite",
      success: next ? "Added to favorites" : "Removed from favorites",
      error: "Error updating favorite",
    });
    try {
      await promise;
    } catch (error) {
      setIsFavorite(previous); // rollback on failure
      console.error("Error updating favorite:", error);
    }
  }

  return (
    <div className="flex items-center">
      <Tooltip>
        <TooltipTrigger asChild>
      <button
        onClick={handleToggleFavorite}
        aria-label={isFavorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={isFavorite}
        className="inline-flex h-8 w-8 items-center justify-center rounded-md hover:bg-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
        <Star
          className={`w-5 h-5 ${
              isFavorite
              ? "fill-yellow-400 text-yellow-400"
              : "text-muted-foreground"
            }`}
            />
      </button>
            </TooltipTrigger>
            <TooltipContent>
                {isFavorite ? "Remove from favorites" : "Add to favorites"}
            </TooltipContent>
            </Tooltip>
    </div>
  );
};

export default FavoriteStarSwitch;