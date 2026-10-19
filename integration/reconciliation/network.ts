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
    const normalized = (
      net as unknown as {
        _normalizeArgs(
          args: unknown[],
        ): [{ host?: string; port?: number; path?: string }];
      }
    )._normalizeArgs(args);
    assertEmulatorSocket(normalized[0]);
    return Reflect.apply(original, this, args);
  } as typeof original;
  return () => {
    net.Socket.prototype.connect = original;
  };
}
