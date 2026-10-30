import { Contract, type ContractEventPayload, type Provider } from "ethers";
import { readSnapshot, TURING_ABI, type Snapshot } from "./turing";

type Observer = {
  snapshot: (snapshot: Snapshot) => void;
  error: (cause: unknown) => void;
  refreshing: (refreshing: boolean) => void;
};

// Keep events arriving during a read queued, so a newer block is never lost.
export function synchronizeTuring(
  provider: Provider,
  address: string,
  chainId: number,
  subscribe: boolean,
  observer: Observer,
) {
  const contract = new Contract(address, TURING_ABI, provider);
  let active = true;
  let pending = false;
  let minimumBlock = 0;
  let running: Promise<void> | null = null;

  function refresh(block = 0): Promise<void> {
    if (!active) return Promise.resolve();
    minimumBlock = Math.max(minimumBlock, block);
    pending = true;
    if (running) return running;
    running = (async () => {
      observer.refreshing(true);
      // Group events emitted by the same transaction into a single read.
      await Promise.resolve();
      try {
        while (active && pending) {
          pending = false;
          try {
            const snapshot = await readSnapshot(
              provider,
              address,
              chainId,
              minimumBlock,
            );
            if (active) observer.snapshot(snapshot);
          } catch (cause) {
            if (active) observer.error(cause);
          }
        }
      } finally {
        running = null;
        if (active) observer.refreshing(false);
      }
    })();
    return running;
  }

  const onEvent = (...args: unknown[]) => {
    if (!active) return;
    const event = args[args.length - 1] as ContractEventPayload;
    void refresh(event.log.blockNumber);
  };

  async function start() {
    try {
      if (subscribe) {
        for (const event of ["VotingChanged", "TuringsEmitted", "Transfer"]) {
          if (!active) break;
          await contract.on(event, onEvent);
        }
      }
      if (active) await refresh();
    } catch (cause) {
      if (active) {
        observer.error(cause);
        observer.refreshing(false);
      }
    } finally {
      if (!active) await contract.removeAllListeners();
    }
  }
  void start();

  return {
    refresh: (minimumBlock?: number) => refresh(minimumBlock),
    stop() {
      active = false;
      pending = false;
      void contract.removeAllListeners().catch(() => {});
    },
  };
}
