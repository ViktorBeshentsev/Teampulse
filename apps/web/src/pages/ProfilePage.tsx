import { useState } from "react";
import type { ChangeEvent } from "react";
import { useParams } from "react-router-dom";
import { Pencil } from "lucide-react";
import { uploadImage } from "../api/uploads";
import Avatar from "../components/Avatar";
import { useCurrentUser, useUpdateProfile } from "../hooks/useAuth";
import { useResolvedUser } from "../hooks/useUsers";

function formatDate(isoDate: string): string {
  return new Date(isoDate).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

// The `/profile/:name` route's element — reached by clicking a user's own
// name in the top bar (TopBarUserMenu.tsx). `name` is the profile owner's
// `User.name` with whitespace stripped (see useResolvedUser), not a
// database id, matching this app's human-readable-URL convention elsewhere.
function ProfilePage() {
  const { name } = useParams<{ name: string }>();
  const { data: currentUser } = useCurrentUser();
  const { user, isLoading, isError } = useResolvedUser(name);
  const updateProfile = useUpdateProfile();
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!name) {
    return null;
  }

  if (isLoading) {
    return <p className="text-sm text-slate-500">Loading profile…</p>;
  }

  if (isError || !user) {
    return <p className="text-sm text-danger">Profile not found.</p>;
  }

  const isOwnProfile = currentUser?.id === user.id;

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    setError(null);
    setIsUploading(true);
    try {
      const { url } = await uploadImage(file);
      updateProfile.mutate(
        { avatarUrl: url },
        {
          onError: () => setError("Failed to update avatar."),
          onSettled: () => setIsUploading(false),
        },
      );
    } catch {
      setError("Failed to upload image.");
      setIsUploading(false);
    }
  };

  const handleRemovePhoto = () => {
    setError(null);
    updateProfile.mutate(
      { avatarUrl: null },
      { onError: () => setError("Failed to remove avatar.") },
    );
  };

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 pt-8">
      <div className="group relative">
        <Avatar name={user.name} avatarUrl={user.avatarUrl} className="h-24 w-24 text-2xl" />
        {isOwnProfile && (
          <label className="absolute bottom-0 right-0 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-slate-700 text-white opacity-0 hover:bg-slate-800 group-hover:opacity-100">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            <input
              type="file"
              aria-label="Change photo"
              accept="image/png,image/jpeg,image/gif,image/webp"
              className="hidden"
              onChange={handleFileChange}
              disabled={isUploading}
            />
          </label>
        )}
      </div>
      {isOwnProfile && user.avatarUrl && (
        <button
          type="button"
          className="text-xs text-slate-400 hover:text-danger"
          onClick={handleRemovePhoto}
          disabled={updateProfile.isPending}
        >
          Remove photo
        </button>
      )}
      {isUploading && <p className="text-xs text-slate-500">Uploading…</p>}
      {error && <p className="text-xs text-danger">{error}</p>}

      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="text-lg font-semibold text-ink">{user.name}</h1>
        <p className="text-sm text-slate-500">{user.email}</p>
        <p className="text-xs text-slate-400">Member since {formatDate(user.createdAt)}</p>
        <p className="text-xs text-slate-400">ID: {user.id}</p>
      </div>
    </div>
  );
}

export default ProfilePage;
