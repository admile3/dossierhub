import type { ReadPort } from "./firestore-read";
export type Fixture = {
  documents: Record<string, Record<string, unknown>>;
  accountUids: string[];
};
/** Offline adapter: no credential import, network, application endpoints or side effects. */
export function fixtureReader(fixture: Fixture): ReadPort {
  return {
    async list(path, projection, token) {
      const all = Object.entries(fixture.documents)
        .filter(
          ([key]) =>
            key.startsWith(path + "/") &&
            !key.slice(path.length + 1).includes("/"),
        )
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
      const start = token ? Number(token) : 0;
      if (!Number.isInteger(start) || start < 0)
        throw Error("invalid_fixture_cursor");
      const slice = all.slice(start, start + 25);
      return {
        documents: slice.map(([key, data]) => ({
          id: key.split("/").at(-1)!,
          data: Object.fromEntries(
            projection
              .filter((f) => Object.hasOwn(data, f))
              .map((f) => [f, data[f]]),
          ),
        })),
        ...(start + 25 < all.length ? { next: String(start + 25) } : {}),
      };
    },
    async get(path, projection) {
      const data = fixture.documents[path];
      return data
        ? {
            id: path.split("/").at(-1)!,
            data: Object.fromEntries(
              projection
                .filter((f) => Object.hasOwn(data, f))
                .map((f) => [f, data[f]]),
            ),
          }
        : null;
    },
  };
}
