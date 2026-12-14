/** Test-only target policy. Never imported by application or worker builds. */
export const emulatorTarget = {
  project: "demo-dossierhub-reconciliation",
  bucket: "demo-dossierhub-reconciliation.appspot.com",
  firestore: "127.0.0.1:18080",
  storage: "127.0.0.1:19199",
} as const;
const expected: Record<string, string> = {
  FIREBASE_ADMIN_PROJECT_ID: emulatorTarget.project,
  GCLOUD_PROJECT: emulatorTarget.project,
  GOOGLE_CLOUD_PROJECT: emulatorTarget.project,
  FIREBASE_ADMIN_STORAGE_BUCKET: emulatorTarget.bucket,
  FIRESTORE_EMULATOR_HOST: emulatorTarget.firestore,
  FIREBASE_STORAGE_EMULATOR_HOST: emulatorTarget.storage,
  STORAGE_EMULATOR_HOST: `http://${emulatorTarget.storage}`,
};
export function assertEmulatorEnvironment(
  env: Readonly<Record<string, string | undefined>>,
  requireAll = true,
) {
  if ((requireAll || env.NODE_ENV) && env.NODE_ENV !== "test")
    throw new Error("Emulator tests require NODE_ENV=test");
  for (const [key, value] of Object.entries(expected)) {
    if ((requireAll || env[key]) && env[key] !== value)
      throw new Error(`Unsafe emulator configuration: ${key}`);
  }
  for (const key of Object.keys(env)) {
    if (
      env[key] &&
      (/PRIVATE_KEY|CLIENT_EMAIL|CREDENTIAL|ACCESS_TOKEN|REFRESH_TOKEN|FIREBASE_TOKEN|GOOGLE_API_KEY/.test(
        key,
      ) ||
        key === "FIREBASE_AUTH_EMULATOR_HOST")
    )
      throw new Error(
        `Credentials or unrelated emulator configuration forbidden: ${key}`,
      );
  }
  if (env.FIREBASE_CONFIG) {
    let config;
    try {
      config = JSON.parse(env.FIREBASE_CONFIG);
    } catch {
      throw new Error("Invalid emulator FIREBASE_CONFIG JSON");
    }
    if (
      !config ||
      typeof config !== "object" ||
      Object.keys(config).some(
        (key) => !["projectId", "storageBucket", "databaseURL"].includes(key),
      ) ||
      config.projectId !== emulatorTarget.project ||
      (config.storageBucket &&
        config.storageBucket !== emulatorTarget.bucket) ||
      (config.databaseURL &&
        config.databaseURL !==
          `https://${emulatorTarget.project}.firebaseio.com`)
    )
      throw new Error("Unsafe FIREBASE_CONFIG");
  }
}
export function emulatorEnvironment(
  env: Readonly<Record<string, string | undefined>>,
): NodeJS.ProcessEnv {
  assertEmulatorEnvironment(env, false);
  return { ...expected, NODE_ENV: "test", CI: "true" };
}
/** Restrict every SDK TCP connection, including gRPC and metadata/token discovery. */
export function assertEmulatorSocket(options: {
  host?: string;
  port?: number | string;
  path?: string;
}) {
  if (
    options.path ||
    options.host !== "127.0.0.1" ||
    ![18080, 19199].includes(Number(options.port))
  )
    throw new Error("Emulator test blocked non-emulator connection");
}
