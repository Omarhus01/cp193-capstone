import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { SearchIcon } from "@/components/icons";
import { Link } from "@/i18n/navigation";
import { AuthControls } from "./AuthControls";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { MobileMenu } from "./MobileMenu";
import { SearchBar } from "./SearchBar";
import { SiteNav } from "./SiteNav";

/**
 * The top bar on every page. On phones the navigation, language and account controls move into
 * the menu button's panel.
 *
 * The switch is a container query in rem, not a screen breakpoint: with the text size turned up,
 * the bar needs more room, so it keeps the phone layout until the full one fits (issue 68). A
 * container query also makes the header a stacking context, hence z-30, so its menus stay above
 * the sticky columns below it.
 */
export function Header() {
  const t = useTranslations("header");
  return (
    <header className="@container relative z-30 border-b border-line bg-white">
      <div className="mx-auto flex max-w-7xl items-center gap-[12px] px-[16px] py-3 @3xl:gap-6 lg:px-6">
        {/* The name may wrap at its space onto two lines, so the buttons beside it stay on screen. */}
        <Link href="/" className="min-w-0 text-lg font-semibold break-words break-keep text-brand">
          {t("logo")}
        </Link>

        <div className="hidden min-w-0 flex-1 items-center gap-6 @3xl:flex">
          <SiteNav />
          <SearchBar />
          <div className="ml-auto flex items-center gap-4">
            {/* Both read request data (URL, session cookie), so they stream in after the shell. */}
            <Suspense fallback={<span className="inline-block w-36" />}>
              <LanguageSwitcher />
            </Suspense>
            <Suspense fallback={null}>
              <AuthControls variant="menu" />
            </Suspense>
          </div>
        </div>

        <div className="ml-auto flex shrink-0 items-center gap-1 @3xl:hidden">
          {/* Search arrives in sprint 2, like the disabled search bar on wider screens. The two
              buttons, and the bar's side padding, keep a fixed size, so large text leaves the site
              name room. */}
          <button
            type="button"
            disabled
            aria-label={t("searchComingSoon")}
            title={t("searchComingSoon")}
            className="cursor-not-allowed rounded-md p-[8px] text-ink"
          >
            <SearchIcon className="size-[24px]" />
          </button>
          <MobileMenu openLabel={t("menu")} closeLabel={t("closeMenu")}>
            <SiteNav />
            <Suspense fallback={null}>
              <LanguageSwitcher />
            </Suspense>
            <Suspense fallback={null}>
              <AuthControls variant="inline" />
            </Suspense>
          </MobileMenu>
        </div>
      </div>
    </header>
  );
}
