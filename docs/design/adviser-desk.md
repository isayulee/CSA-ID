# Adviser Desk design rules

Use Adviser Desk for private Portal work and the Profile editor. The shipped frame is [PortalShell](../../components/portal/portal-shell.tsx), with its mark, theme control, and saved preference supplied by [adviser-desk-chrome.tsx](../../components/portal/adviser-desk-chrome.tsx). Use `/portal`, `/portal/tasks`, or the route named in the ticket when checking a port.

## Palette and shared tokens

Reuse the warm canvas, crimson navigation rail, and gold highlights from [adviser-desk.module.css](../../components/portal/adviser-desk.module.css). Apply tokens by purpose so the same controls work in both themes.

| Purpose | Tokens |
| --- | --- |
| Canvas, panels, and inset surfaces | `--paper`, `--surface`, `--soft` |
| Primary and secondary text | `--text`, `--muted` |
| Separators and control boundaries | `--line`, `--control` |
| Links, primary actions, and focus | `--accent`, `--button`, `--button-hover`, `--focus` |
| Rail background, labels, and selection | `--rail`, `--rail-ink`, `--rail-muted`, `--rail-active` |
| Brand mark and selected navigation icon | `--gold` |

The light palette starts with `--paper: #fbf7f2` and `--accent: #931d30`. Dark mode uses `--paper: #191516` and `--accent: #ffacb6`. Both modes keep the crimson rail. Use the existing Host Grotesk typography, heading scale, and visible focus outline. Use tabular numerals where aligned times or counts improve scanning. Use text, and an icon where helpful, to distinguish urgent, successful, or unavailable states.

The shell owns the current scoped palette. Move the shared color, type, and spacing tokens to [app/globals.css](../../app/globals.css) in #201, retaining the Adviser Desk theme scope and keeping a single definition for each token. Use the canonical names and shared type and spacing values in ported styles. Follow the shell’s responsive page inset and use its panel and control spacing for new screens. Existing aliases support screens during the rollout. Preserve the Published Profile's independent styling at `/id/<slug>`. Keep the Adviser Desk mark in the private frame and reserve Mapúa marks for their approved placements. [Shared token rollout](https://github.com/isayulee/CSA-ID/issues/201)

## Frame and navigation

Reuse the branded rail, Skip to content link, top bar, theme switch, and `main#portal-main` from PortalShell. The page supplies the heading, primary action, and content. Keep the current destination marked with `aria-current="page"`. Show live Administrator destinations only when their route and authorization are shipped. The current **Administrator preview** navigation is for local preview screens.

At 760px and below, the rail moves above the workspace. Keep page-level actions reachable, let content wrap, and contain wide tables, calendars, or Boards within their own scrollable region. Keep the theme switch in the shared top bar. The shell defaults to light, saves the choice in `csa-adviser-desk-theme`, and follows preference changes across tabs.

## Loading, empty, and error states

- Keep the shell and page heading visible while content loads. Use a skeleton shaped like the content when it helps preserve layout. Disable only the action in flight and announce its status.
- Name the specific empty state, such as “No Teaching Kits match these filters” or “You have no open Tasks assigned to you.” Show the next action when the viewer can take it.
- Put validation next to the affected fields. Keep entered values on a recoverable error, provide a retry where appropriate, and announce errors and success messages to assistive technology.
- Treat a failed load separately from an empty result. Preserve each route's access behavior, including a 404 for a resource the viewer cannot see.
- Verify keyboard navigation, visible focus, readable contrast, and the real route in both themes at desktop and phone sizes.

## Portal rollout

Apply these rules to the frame and screen ports tracked in #228 and #229–#238. Use each ticket's route and acceptance criteria to decide which behavior to verify. The Profile editor may use the frame while the Published Profile retains its independent styling. Public sign-in and error surfaces may reuse the agreed visual tokens as their tickets specify. [Portal rollout](https://github.com/isayulee/CSA-ID/issues/228)
