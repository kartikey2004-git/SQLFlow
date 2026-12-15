import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getProgress, updateProgress } from "@/services/progress.service";

type ProgressUpdates = Parameters<typeof updateProgress>[1];

export function useProgress(assignmentId: number | undefined, userId: number | undefined) {
  const queryClient = useQueryClient();
  const [failed, setFailed] = useState(false);
  const key = ["progress", userId, assignmentId];

  const query = useQuery({
    queryKey: key,
    queryFn: () => getProgress(assignmentId!),
    enabled: Boolean(assignmentId) && Boolean(userId),
  });

  const mutation = useMutation({
    mutationFn: (updates: ProgressUpdates) => updateProgress(assignmentId!, updates),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: ["progress", "all", userId] });
      setFailed(false);
    },
    onError: (err) => {
      console.error("Failed to update progress:", err);
      setFailed(true);
    },
  });

  return {
    data: query.data,
    save: mutation.mutate,
    saving: mutation.isPending,
    saved: mutation.isSuccess,
    failed,
  };
}
