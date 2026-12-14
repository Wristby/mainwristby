import type { Client } from "@shared/schema";

export function filterProfilesByType(
  profiles: Client[] | undefined,
  type: "client" | "dealer",
  search: string,
) {
  const normalizedSearch = search.trim().toLowerCase();
  return profiles?.filter((profile) => {
    const searchable = [profile.name, profile.email, profile.phone, profile.socialHandle, profile.city, profile.country]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return profile.type === type && (!normalizedSearch || searchable.includes(normalizedSearch));
  });
}
