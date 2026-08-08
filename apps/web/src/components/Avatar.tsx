import { initials } from "../lib/initials";

interface AvatarProps {
  name: string;
  avatarUrl?: string;
  // Caller controls exact size/text classes (h-*, w-*, text-*) — this
  // component only owns the shape/color/image-vs-initials branch, the same
  // "image if avatarUrl is set, else an initials circle" shown in
  // TopBarUserMenu/ProfilePage (now here) and TaskCard/BacklogList.
  className: string;
}

function Avatar({ name, avatarUrl, className }: AvatarProps) {
  if (avatarUrl) {
    return <img src={avatarUrl} alt={name} title={name} className={`rounded-full object-cover ${className}`} />;
  }
  return (
    <span
      title={name}
      className={`flex items-center justify-center rounded-full bg-primary-light/40 font-semibold text-primary-dark ${className}`}
    >
      {initials(name)}
    </span>
  );
}

export default Avatar;
