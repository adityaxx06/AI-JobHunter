// In-flight GET de-duplication (no network: fetch is mocked).
// Each test uses its own query parameters, because in-flight entries are
// module-level state shared across tests.
import { afterEach, describe, expect, it, vi } from "vitest";
import { getHealth, getJobs, getNews } from "@/lib/api";

function deferredFetch() {
  const resolvers: Array<(value: Response) => void> = [];
  const fetchMock = vi.fn(
    () =>
      new Promise<Response>((resolve) => {
        resolvers.push(resolve);
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  const respondAll = (body: unknown = {}) =>
    resolvers.splice(0).forEach((resolve) => resolve(new Response(JSON.stringify(body), { status: 200 })));
  return { fetchMock, respondAll };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("api request de-duplication", () => {
  it("shares one fetch between identical GETs in flight, then fetches fresh", async () => {
    const { fetchMock, respondAll } = deferredFetch();
    const first = getJobs({ limit: 1, offset: 0 });
    const second = getJobs({ limit: 1, offset: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    respondAll({ items: [], count: 72, limit: 1, offset: 0 });
    expect((await first).count).toBe(72);
    expect((await second).count).toBe(72);

    const third = getJobs({ limit: 1, offset: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    respondAll({ items: [], count: 73, limit: 1, offset: 0 });
    expect((await third).count).toBe(73);
  });

  it("does not share requests with different parameters", async () => {
    const { fetchMock, respondAll } = deferredFetch();
    const a = getJobs({ limit: 2, offset: 0 });
    const b = getJobs({ limit: 3, offset: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    respondAll();
    await Promise.all([a, b]);
  });

  it("never shares a request that carries an AbortSignal", async () => {
    const { fetchMock, respondAll } = deferredFetch();
    const calls = [
      getHealth(new AbortController().signal),
      getHealth(new AbortController().signal),
      getNews({}, new AbortController().signal),
    ];
    expect(fetchMock).toHaveBeenCalledTimes(3);
    respondAll();
    await Promise.all(calls);
  });

  it("forgets a failed request so a retry hits the network again", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new TypeError("offline"))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [], count: 1, limit: 4, offset: 0 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getJobs({ limit: 4, offset: 0 })).rejects.toThrow("Unable to reach");
    expect((await getJobs({ limit: 4, offset: 0 })).count).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not reuse a request that has been hanging too long", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 4, 12, 0, 0));
    const { fetchMock, respondAll } = deferredFetch();
    const stuck = getJobs({ limit: 5, offset: 0 });
    vi.setSystemTime(new Date(2026, 11, 4, 12, 0, 16));
    const retry = getJobs({ limit: 5, offset: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    respondAll();
    await Promise.all([stuck, retry]);
  });
});
