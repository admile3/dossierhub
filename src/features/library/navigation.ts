import { recordCategorySchema, type recordCategories } from "@/schemas/record";
export type RecordCategory = keyof typeof recordCategories;
export type LibraryNavigation = {
  category: RecordCategory | "";
  create: boolean;
};
export function parseLibraryNavigation(
  params: Record<string, string | string[] | undefined>,
): LibraryNavigation {
  const category = recordCategorySchema.safeParse(params.category);
  return {
    category: category.success ? category.data : "",
    create: params.action === "create",
  };
}
export function categoryLibraryHref(category: RecordCategory) {
  return `/library?${new URLSearchParams({ category })}`;
}
