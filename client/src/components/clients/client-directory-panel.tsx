import type { Client } from "@shared/schema";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Globe, Mail, Phone, Search, Star, Trash2, User } from "lucide-react";
import { useLocation } from "wouter";
import { getClientDirectoryPath, getClientProfilePath } from "@/lib/client-directory-navigation";

type ClientDirectoryPanelProps = {
  profileType: "client" | "dealer";
  profiles: Client[] | undefined;
  search: string;
  onSearchChange: (search: string) => void;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onDelete: (id: number, name: string, profileType: "client" | "dealer") => void;
  isDeleting: boolean;
};

export function ClientDirectoryPanel({
  profileType,
  profiles,
  search,
  onSearchChange,
  isLoading,
  isError,
  onRetry,
  onDelete,
  isDeleting,
}: ClientDirectoryPanelProps) {
  const [, setLocation] = useLocation();
  const label = profileType === "client" ? "clients" : "dealers";
  const openProfile = (profileId: number) => {
    const scrollTop = Math.max(0, document.querySelector<HTMLElement>(".wm-main-scroll")?.scrollTop ?? 0);
    const directoryPath = getClientDirectoryPath(profileType, scrollTop);
    // Keep a one-use marker on this history entry so browser Back can restore it too.
    window.history.replaceState(window.history.state, "", directoryPath);
    setLocation(getClientProfilePath(profileId, profileType, scrollTop));
  };
  const normalizedSearch = search.trim();
  const filteredProfiles = profiles?.filter((profile) =>
    profile.name.toLowerCase().includes(normalizedSearch.toLowerCase())
    || profile.email?.toLowerCase().includes(normalizedSearch.toLowerCase())
    || profile.phone?.toLowerCase().includes(normalizedSearch.toLowerCase())
    || profile.socialHandle?.toLowerCase().includes(normalizedSearch.toLowerCase())
    || profile.city?.toLowerCase().includes(normalizedSearch.toLowerCase())
    || profile.country?.toLowerCase().includes(normalizedSearch.toLowerCase())
  );

  return (
    <>
      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" aria-hidden="true" />
        <Input
          aria-label={`Search ${label}`}
          placeholder={`Search ${label}...`}
          className="pl-10 bg-white border-slate-200 text-slate-900 placeholder:text-slate-400 focus:ring-emerald-500/50"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
        />
      </div>

      <div className="rounded-lg border border-slate-200 overflow-hidden bg-white">
        <Table>
          <TableHeader className="bg-slate-50">
            <TableRow className="border-slate-200 hover:bg-slate-50">
              <TableHead className="text-slate-500">Name</TableHead>
              <TableHead className="text-slate-500">Type</TableHead>
              <TableHead className="text-slate-500">Contact</TableHead>
              <TableHead className="text-slate-500 text-right">Added</TableHead>
              <TableHead className="w-[50px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow>
                <TableCell colSpan={5} className="py-5">
                  <span className="sr-only">Loading profiles</span>
                  <div className="space-y-4" aria-hidden="true">
                    {[0, 1, 2].map((row) => (
                      <div key={row} className="flex items-center gap-4">
                        <div className="h-9 w-9 rounded-full bg-slate-100 animate-pulse" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-1/3 rounded bg-slate-100 animate-pulse" />
                          <div className="h-2.5 w-1/2 rounded bg-slate-50 animate-pulse" />
                        </div>
                        <div className="hidden h-3 w-24 rounded bg-slate-100 animate-pulse sm:block" />
                      </div>
                    ))}
                  </div>
                </TableCell>
              </TableRow>
            ) : isError ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center">
                  <p className="text-sm text-slate-600">Unable to load {label}.</p>
                  <Button type="button" variant="outline" size="sm" onClick={onRetry} className="mt-3">Try again</Button>
                </TableCell>
              </TableRow>
            ) : filteredProfiles?.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-center py-8 text-slate-400">
                  {normalizedSearch ? `No ${label} match “${search.trim()}”.` : `No ${label} yet.`}
                </TableCell>
              </TableRow>
            ) : (
              filteredProfiles?.map((profile) => (
                <TableRow
                  key={profile.id}
                  className="border-slate-100 hover:bg-slate-50 cursor-pointer group transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-700"
                  role="link"
                  tabIndex={0}
                  aria-label={`Open ${profile.name} profile`}
                  onClick={() => openProfile(profile.id)}
                  onKeyDown={(event) => {
                    if (event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      openProfile(profile.id);
                    }
                  }}
                >
                  <TableCell className="font-medium text-slate-900 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 relative">
                      <User className="w-4 h-4" aria-hidden="true" />
                      {profile.isVip && (
                        <div className="absolute -top-1 -right-1 bg-amber-500 rounded-full p-0.5 border border-white">
                          <Star className="w-2 h-2 text-white fill-current" aria-hidden="true" />
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col">
                      <span className="flex items-center gap-2">
                        {profile.name}
                        {profile.isVip && <Badge className="bg-amber-50 text-amber-600 border-amber-100 text-[10px] h-4">VIP</Badge>}
                      </span>
                      {profile.notes && <span className="text-[10px] text-slate-400 line-clamp-1 max-w-[200px]">{profile.notes}</span>}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={profile.type === "dealer" ? "text-amber-600 border-amber-200 bg-amber-50" : "text-blue-600 border-blue-200 bg-blue-50"}
                    >
                      {profile.type}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      {profile.email && (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Mail className="w-3 h-3" aria-hidden="true" /> {profile.email}
                        </div>
                      )}
                      {profile.phone && (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Phone className="w-3 h-3" aria-hidden="true" /> {profile.phone}
                        </div>
                      )}
                      {profile.country && (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Globe className="w-3 h-3" aria-hidden="true" /> {profile.country}
                        </div>
                      )}
                      {profile.website && (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Globe className="w-3 h-3 text-blue-400" aria-hidden="true" />
                          <a
                            href={profile.website.startsWith("http") ? profile.website : `https://${profile.website}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hover:text-blue-600 transition-colors"
                            onClick={(event) => event.stopPropagation()}
                          >
                            {profile.website.replace(/^https?:\/\/(www\.)?/, "")}
                          </a>
                        </div>
                      )}
                    </div>
                  </TableCell>
                  <TableCell className="text-right text-slate-400 text-xs">
                    {profile.createdAt ? new Date(profile.createdAt).toLocaleDateString() : "-"}
                  </TableCell>
                  <TableCell onClick={(event) => event.stopPropagation()} className="text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Delete ${profile.name}`}
                      title={`Delete ${profileType}`}
                      disabled={isDeleting}
                      onClick={() => onDelete(profile.id, profile.name, profileType)}
                      className="h-8 w-8 text-red-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
