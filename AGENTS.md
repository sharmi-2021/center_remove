<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

- Shared header, footer and mobile bottom nav live in src/components/SiteShell.tsx, mounted in __root; trust contact details live in src/lib/site.ts so they are edited in one place.
- There is no backend: the app must not use Supabase, Lovable Cloud, server functions or any HTTP API for data, because the owner chose a fully standalone site; admin accounts, the admin session, all admin content and visitor form submissions live in this browser's localStorage.
- All storage access goes through src/lib/api.ts (the `api` object, async like a REST client); components never touch localStorage for site data directly, so keys and rules live in one place.
- Storage reads happen in the browser only (useQuery, no route loaders), so server and client content match on first render; public hooks (useMission, useCauses, useDonation, useLeaders({ fallback: true }), useAnnouncement, useGalleryItems) return built-in defaults when nothing is saved or storage is blocked.
- /admin is gated by Sign In / Sign Up kept in localStorage (salted SHA-256 hashes, no built-in account; sign-up creates the account, then the admin signs in), and api.ts refuses admin writes and private reads without that session; it is a convenience gate, not security, so never put a plain password in code or storage.
- Mission, causes and donation details are validated JSON documents in the settings record (Zod schemas in src/lib); a photo is saved with its document in one api.settings.put call (UPLOAD_TOKEN is replaced by the stored photo name, replaced photos are listed in `remove`) so content and photos stay consistent. Existing portal causes are defaults until the first save, while impact counters remain in portal.ts.
- Uploaded photos are shrunk to JPEG data URLs under their own localStorage keys (uploadUrl in api.ts resolves a name) to stay inside the browser's storage limit, and render through SafeImage or a static fallback; the logo, default cause photos and real trust photographs are static files in public/ (listed once in src/lib/trust-photos.ts), never CDN pointers; the hero slideshow keeps its own bundled imagery.
- Home cinematic slideshow lives in a dedicated HeroSlideshow component with local imagery, pause controls and reduced-motion support, keeping presentation independent of site content storage.
- Volunteer registration validates with a shared Zod schema ; submissions are saved in localStorage, with a pending list retried if a save fails.
- Contact, booking and inquiry submission uses a shared validated WhatsApp formatter and redirects only after the inquiry is saved, so leaving the page cannot lose the saved copy.
- Keep all seven primary links in the header/menu and a separate five-item mobile bottom navigation so navigation does not overflow small screens; preserve /programs for existing links.
