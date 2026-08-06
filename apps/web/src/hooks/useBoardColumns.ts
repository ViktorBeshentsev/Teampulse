import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateBoardColumnInput, UpdateBoardColumnInput } from "@teampulse/shared";
import {
  createBoardColumn,
  deleteBoardColumn,
  listBoardColumns,
  updateBoardColumn,
} from "../api/board-columns";

export function useBoardColumns(boardId: string | undefined) {
  return useQuery({
    queryKey: ["board-columns", boardId ?? "none"],
    queryFn: () => listBoardColumns(boardId as string),
    enabled: Boolean(boardId),
  });
}

export function useCreateBoardColumn(boardId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBoardColumnInput) => createBoardColumn(boardId as string, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["board-columns", boardId ?? "none"] });
    },
  });
}

export function useUpdateBoardColumn(boardId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateBoardColumnInput }) => updateBoardColumn(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["board-columns", boardId ?? "none"] });
    },
  });
}

export function useDeleteBoardColumn(boardId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteBoardColumn(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["board-columns", boardId ?? "none"] });
    },
  });
}
