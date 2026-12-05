// From the official Fiber docs ("Run a Fiber WASM Node in Your Browser", Testnet configuration for 0.10.1):
// @fiber-pay/sdk 0.3.1 ships an obsolete Testnet CKB Auth cell dependency; this factory swaps in the one
// from the official v0.10.1 Testnet config. It only touches Testnet configs.
import type { FiberWasmFactory } from "@fiber-pay/sdk/browser";

const OLD_CKB_AUTH = "0x5a5288769cecde6451cb5d301416c297a6da43dc3ac2f3253542b4082478b19b";
const NEW_CKB_AUTH = "0x12c569a258dd9c5bd99f632bb8314b1263b90921ba31496467580d6b79dd14a7";

export async function createTestnetFiberFactory(): Promise<FiberWasmFactory> {
  const { Fiber } = await import("@nervosnetwork/fiber-js");
  return () => {
    const fiber = new Fiber();
    return {
      start: (config, fiberKeyPair, ckbSecretKey, chainSpec, logLevel, databasePrefix) =>
        fiber.start(
          /chain:\s*testnet\b/.test(config) ? config.replaceAll(OLD_CKB_AUTH, NEW_CKB_AUTH) : config,
          fiberKeyPair,
          ckbSecretKey,
          chainSpec,
          logLevel,
          databasePrefix,
        ),
      stop: () => fiber.stop(),
      invokeCommand: (name, args) => fiber.invokeCommand(name, args),
    };
  };
}
