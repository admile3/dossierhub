import net from "node:net";
import { assertEmulatorSocket } from "./isolation";
/** Process-local test fence, installed before Firebase SDK imports/use. */
export function installEmulatorSocketFence() {
  const original = net.Socket.prototype.connect;
  // HTTP(S), HTTP2/gRPC and token/metadata discovery all reach Socket.connect.
  // A direct assignment survives restoreAllMocks used for injected failures.
  net.Socket.prototype.connect = function (
    this: net.Socket,
    ...args: unknown[]
  ) {
    // net.createConnection (including fetch/Undici) passes a single array of
    // already-normalized arguments. Unwrap it before checking the endpoint.
    const normalized = (
      net as unknown as {
        _normalizeArgs(
          args: unknown[],
        ): [{ host?: string; port?: number; path?: string }];
      }
    )._normalizeArgs(Array.isArray(args[0]) ? args[0] : args);
    assertEmulatorSocket(normalized[0]);
    // Forward only the validated form; never check one target then connect
    // using a differently interpreted original argument array.
    return Reflect.apply(original, this, normalized);
  } as typeof original;
  return () => {
    net.Socket.prototype.connect = original;
  };
}
