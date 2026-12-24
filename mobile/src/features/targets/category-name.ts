import type { components } from '@/api/schema';
import i18n from '@/lib/i18n';

/** The category's name in the app language — the API sends per-language names alongside the default. */
export function categoryName(category: components['schemas']['Category'] | undefined): string | undefined {
  if (!category) return undefined;
  return category.name_translations?.[i18n.language] || category.name;
}

/**
 * A short name for tight spots like Home's category cards, where the full
 * name ("Online Sellers & Delivery") runs to three lines. Known categories
 * have one in the app's copy; others fall back to the full name.
 */
export function categoryShortName(category: components['schemas']['Category'] | undefined): string | undefined {
  const key = category?.code && `categoryShort.${category.code}`;
  return key && i18n.exists(key) ? i18n.t(key) : categoryName(category);
}
