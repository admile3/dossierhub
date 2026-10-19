import { describe, expect, it } from "vitest";
import { recordDraftSchema } from "../src/schemas/record";
describe("record draft validation", () => { it("rejects empty titles", () => { expect(recordDraftSchema.safeParse({title:" ",type:"publication"}).success).toBe(false); }); it("accepts a valid academic record", () => { expect(recordDraftSchema.safeParse({title:"Article",type:"publication"}).success).toBe(true); }); });
