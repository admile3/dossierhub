import { afterAll } from "vitest";
import { assertEmulatorEnvironment } from "./isolation";
import { installEmulatorSocketFence } from "./network";
assertEmulatorEnvironment(process.env);
const restore = installEmulatorSocketFence();
afterAll(restore);
