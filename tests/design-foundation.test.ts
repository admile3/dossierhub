import { expect, it } from "vitest";
import { cn } from "@/lib/utils";
import config from "../components.json";

it("composes conditional classes and resolves conflicting Tailwind utilities", () => {
  expect(
    cn("px-2 py-1", false && "hidden", { "text-sm": true }, ["px-4"]),
  ).toBe("py-1 text-sm px-4");
  expect(cn("hover:bg-blue-500", "hover:bg-blue-700", "bg-white")).toBe(
    "hover:bg-blue-700 bg-white",
  );
});

it("pins Base/Lucide metadata to the existing stylesheet without custom registries", () => {
  expect(config.style).toBe("base-nova");
  expect(config.iconLibrary).toBe("lucide");
  expect(config.tailwind).toMatchObject({
    config: "",
    css: "src/styles/globals.css",
    cssVariables: true,
  });
  expect(config.registries).toEqual({});
  expect(config.aliases.utils).toBe("@/lib/utils");
});
