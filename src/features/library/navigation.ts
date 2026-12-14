import { itemReferenceSchema, type ItemReference } from "@/schemas/reference";
import { recordCategorySchema, type recordCategories } from "@/schemas/record";
export type RecordCategory = keyof typeof recordCategories;
export type LibraryNavigation = {
  category: RecordCategory | "";
  create: boolean;
  target: ItemReference | null;
  invalidTarget: boolean;
};
export function parseLibraryNavigation(
  params: Record<string, string | string[] | undefined>,
): LibraryNavigation {
  const category = recordCategorySchema.safeParse(params.category);
  const hasTarget =
    params.record !== undefined || params.attachment !== undefined;
  const target = hasTarget
    ? itemReferenceSchema.safeParse(
        params.attachment !== undefined
          ? {
              type: "supportingDocument",
              recordId: params.record,
              id: params.attachment,
            }
          : { type: "academicRecord", id: params.record },
      )
    : null;
  return {
    target: target?.success ? target.data : null,
    invalidTarget: hasTarget && !target?.success,
    category: category.success ? category.data : "",
    create: !hasTarget && params.action === "create",
  };
}
export function categoryLibraryHref(category: RecordCategory) {
  return `/library?${new URLSearchParams({ category })}`;
}
