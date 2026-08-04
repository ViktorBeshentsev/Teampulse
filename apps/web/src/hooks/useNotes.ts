import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateNoteInput, UpdateNoteInput } from "@teampulse/shared";
import { createNote, deleteNote, listNotes, updateNote } from "../api/notes";

const notesKey = (taskId?: string) => ["notes", taskId ?? "all"] as const;

export function useNotes(taskId?: string) {
  return useQuery({
    queryKey: notesKey(taskId),
    queryFn: () => listNotes(taskId),
  });
}

export function useCreateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateNoteInput) => createNote(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notes"] });
    },
  });
}

export function useUpdateNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateNoteInput }) => updateNote(id, input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notes"] });
    },
  });
}

export function useDeleteNote() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNote(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notes"] });
    },
  });
}
