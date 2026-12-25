import { useQuery } from "@tanstack/react-query";
import { api, DEFAULT_ANNOUNCEMENT, DEFAULT_LEADERS, orFallback, uploadUrl } from "./api";

export { DEFAULT_ANNOUNCEMENT, DEFAULT_LEADERS };

/** Admin screens read the real list (errors surface); public pages pass fallback to always show the board. */
export function useLeaders({ fallback = false }: { fallback?: boolean } = {}) {
  return useQuery({
    queryKey: ["leaders", fallback ? "public" : "strict"],
    queryFn: () => (fallback ? orFallback(api.leaders.list, DEFAULT_LEADERS) : api.leaders.list()),
    retry: fallback ? false : 1,
  });
}

export function useAnnouncement() {
  return useQuery({
    queryKey: ["announcement"],
    queryFn: () => orFallback(async () => (await api.settings.get())["announcement"] ?? DEFAULT_ANNOUNCEMENT, DEFAULT_ANNOUNCEMENT),
  });
}

export function useGalleryItems() {
  return useQuery({
    queryKey: ["gallery"],
    queryFn: () => orFallback(async () => (await api.gallery.list()).map((item) => ({ ...item, url: uploadUrl(item.image_path) })), []),
  });
}
