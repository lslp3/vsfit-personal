import { useApp } from '../state/appStore';

export const DEFAULT_BRAND_PRIMARY = '#E11D48';
export const DEFAULT_BRAND_SECONDARY = '#0A0B0E';

function validBrandColor(value: string | null | undefined, fallback: string) {
  return value && /^#[\da-f]{6}$/i.test(value) ? value : fallback;
}

export function useBrandTheme() {
  const brandName = useApp((state) => state.coach.brandName);
  const brandLogoUrl = useApp((state) => state.coach.brandLogoUrl);
  const brandPrimaryColor = useApp((state) => state.coach.brandPrimaryColor);
  const brandSecondaryColor = useApp((state) => state.coach.brandSecondaryColor);
  return {
    brandName: brandName?.trim() || null,
    brandLogoUrl: brandLogoUrl || null,
    primary: validBrandColor(brandPrimaryColor, DEFAULT_BRAND_PRIMARY),
    secondary: validBrandColor(brandSecondaryColor, DEFAULT_BRAND_SECONDARY),
  };
}
