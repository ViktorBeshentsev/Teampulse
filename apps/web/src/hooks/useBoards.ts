import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateBoardInput, UpdateBoardInput } from "@teampulse/shared";
import { createBoard, deleteBoard, listBoards, updateBoard } from "../api/boards";

export function useBoards(workspaceId: string | undefined) {
  return useQuery({
    queryKey: ["boards", workspaceId ?? "none"],
    queryFn: () => listBoards(workspaceId as string),
    enabled: Boolean(workspaceId),
  });
}

export function useCreateBoard(workspaceId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBoardInput) => createBoard(workspaceId as string, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["boards", workspaceId ?? "none"] });
    },
  });
}

export function useUpdateBoard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateBoardInput }) => updateBoard(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["boards"] });
    },
  });
}

export function useDeleteBoard() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteBoard(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["boards"] });
    },
  });
}
