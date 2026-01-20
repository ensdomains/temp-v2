# Plan: Remove L2 from Devnet Setup (L1-Only)

## Overview
Update all devnet scripts, Docker configuration, and test infrastructure to run L1-only, removing all L2 chain creation, cross-chain bridging, and related code. Rename types and functions to reflect the simplified architecture.

## Progress Tracking

| Status | Task |
|--------|------|
| [x] | Refactor `contracts/script/setup.ts` |
| [x] | Simplify `contracts/script/runDevnet.ts` |
| [x] | Simplify `contracts/script/types.ts` |
| [x] | Delete `contracts/script/mockRelay.ts` |
| [x] | Delete `contracts/script/testNames.ts` |
| [x] | Delete `contracts/test/e2e/migration.test.ts` |
| [x] | Update `contracts/test/e2e/test-setup.ts` |
| [x] | Update `contracts/test/e2e/devnet.test.ts` |
| [x] | Update `contracts/test/e2e/resolve.test.ts` |
| [x] | Update `contracts/deploy/l1/04_ETHTLDResolver.ts` |
| [x] | Update `docker-compose.yml` |
| [x] | Update `Dockerfile` |
| [x] | Delete `alto/alto-config-l2.json` |
| [x] | Delete `alto/alto-config-l2-local.json` |
| [x] | Rename `alto/alto-config-l1.json` → `alto-config.json` |
| [x] | Rename `alto/alto-config-l1-local.json` → `alto-config-local.json` |
| [x] | Run verification tests |

---

## Phase 2: Additional Restructuring

| Status | Task |
|--------|------|
| [x] | Rename `deploy/l1/` → `deploy/` (flatten structure) |
| [x] | Update `setup.ts` to reference `deploy/` instead of `deploy/l1` |
| [x] | Update `rocketh.ts` to reference `deploy/` instead of `deploy/l1` |
| [x] | Move `deploy/constants.ts` to `script/deploy-constants.ts` (outside script paths) |
| [x] | Run verification tests |

---

## Architectural Decisions

### ETHTLDResolver Contract
**Decision:** Keep the contract as-is for future L2 support.
- The cross-chain Namechain resolution logic remains in the contract
- In L1-only devnet, the Namechain path is disabled (verifier = zeroAddress)
- V1 fallback resolution still works
- When L2 is added later, the contract is ready

### Gateway Infrastructure
**Decision:** Keep gateway infrastructure (unruggable-gateways lib).
- Still needed for DNS resolution of names on other L2s (Base, Optimism, etc.)
- CCIP-Read support remains for external L2 resolution

### Deploy Folder Structure
**Decision:** Flatten `deploy/l1/` to `deploy/` since there's no L2 deploy anymore.
- `deploy/shared/` remains separate for potential reuse

---

## Decision: ETHTLDResolver (Deploy Script)

**Approach:** Use L1 addresses for `namechainDatastore` and `namechainEthRegistry` constructor parameters.
- The deploy script will pass L1 `RegistryDatastore.address` and `ETHRegistry.address` instead of L2 addresses

---

## Naming Changes

| Old Name | New Name | Reason |
|----------|----------|--------|
| `CrossChainEnvironment` | `DevnetEnvironment` | No longer cross-chain |
| `CrossChainSnapshot` | `StateSnapshot` | Generic state snapshot |
| `CrossChainClient` | `DevnetClient` | Devnet-specific client |
| `setupCrossChainEnvironment()` | `setupDevnet()` | Clearer purpose |
| `ChainDeployment` | `Deployment` | Only one chain now |
| `L1Deployment` | `Deployment` | Only L1, no need for distinction |
| `L2Deployment` | (remove) | No L2 |
| `l1Contracts` | `contracts` | Only one set of contracts |
| `l2Contracts` | (remove) | No L2 |
| `env.l1` | `env.deployment` | Single deployment |

---

## Detailed File Changes

### 1. Core Scripts (`contracts/script/`)

#### `setup.ts` - Major refactoring (~300 lines affected)

**Renames:**
- `CrossChainEnvironment` → `DevnetEnvironment`
- `CrossChainSnapshot` → `StateSnapshot`
- `CrossChainClient` → `DevnetClient`
- `setupCrossChainEnvironment()` → `setupDevnet()`
- `ChainDeployment` class → `Deployment` class
- `L1Deployment` type → `Deployment` type
- `l1Contracts` → `contracts`

**Removals:**
- `DEFAULT_L2_CHAIN_ID` constant (line 46)
- `l2Contracts` definition (lines 98-102)
- `L2Deployment` type export (lines 114-117)
- L2 parameters: `l2ChainId`, `l2Port`, `urgPort` (lines 304, 307-308, 317, 319-320)
- L2 Anvil instance creation (lines 364-368) and startup (lines 383-385)
- L2 transport, chain, client creation (lines 437, 450-455, 458)
- L2 deployment (lines 508-509)
- URG (Unruggable Gateway) setup entirely (lines 511-540)
- L2 ChainDeployment creation (lines 557-568)
- Bidirectional `rx` references (lines 165, 567-568)
- `ansiForChain()` and `nameForChain()` helper functions (lines 123-129)

**Simplifications:**
- `DEFAULT_L1_CHAIN_ID` → `DEFAULT_CHAIN_ID = 0xeeeeed`
- Logging loop (lines 395-428) - single chain
- `findChain()` (lines 591-596) - remove, always return single deployment
- `getBlocks()` → `getBlock()` - return single block, not array
- `saveState()` (lines 608-630) - single client
- `sync()` → simplify to just mine blocks on single chain

**Return object changes:**
```typescript
return {
  accounts,
  namedAccounts,
  deployment,     // was: l1
  // removed: l2, urg
  sync,
  waitFor,
  getBlock,       // was: getBlocks
  saveState,
  shutdown,
};
```

#### `runDevnet.ts` - Simplify

- Update import: `setupCrossChainEnvironment` → `setupDevnet`
- Remove `setupMockRelay` import (line 4)
- Remove `testNames` import (line 6)
- Remove `l2Port: 8546` and `urgPort: 8547` (lines 24-25)
- Remove `setupMockRelay(env)` call (line 48)
- Update chain table to single chain (lines 54-64): use `env.deployment` instead of `[env.l1, env.l2]`
- Remove URG console.log (line 65)
- Update deployment table (lines 67-74): single deployment instead of iterating `[env.l1, env.l2]`
- Remove `--testNames` flag handling (lines 76-78)
- Update `env.sync()` call if signature changes

#### `mockRelay.ts` - DELETE ENTIRELY

- All 220 lines handle cross-chain message relay between L1/L2

#### `testNames.ts` - DELETE ENTIRELY

- Has ~40+ L2 references (`env.l2.contracts.*`, `env.l2.client`, etc.)
- Primarily for L2 testing (ETHRegistry, ETHRegistrar, MockUSDC)
- Only imported by `runDevnet.ts`

#### `types.ts` - Simplify

- Remove `l2Deploy` property from `RockethL1Arguments` (lines 4-6)
- Result:
```typescript
export type RockethL1Arguments = {
  verifierAddress: Address;
};
```

---

### 2. Docker & Configuration

#### `docker-compose.yml` - Remove L2 services

- Remove port mappings: `8546:8546` (line 10), `8547:8547` (line 11)
- Remove expose: `8546`, `8547` (lines 14-15)
- Remove `contract-deployer-l2` service (lines 33-40)
- Remove `alto-l2` service (lines 55-66)
- Remove `mock-paymaster-l2` service (lines 81-92)
- Remove `contract-deployer-l2-local` service (lines 101-105)
- Remove `alto-l2-local` service (lines 118-127)
- Remove `mock-paymaster-l2-local` service (lines 140-149)
- Update volume mount for alto-l1: `alto-config-l1.json` → `alto-config.json` (line 53)
- Update volume mount for alto-l1-local: `alto-config-l1-local.json` → `alto-config-local.json` (line 116)

#### `Dockerfile`

- Remove `EXPOSE 8546` (line 73)
- Remove `EXPOSE 8547` (line 74)
- Update comment on line 71

#### `alto/` - Remove L2 configs

- DELETE `alto-config-l2.json`
- DELETE `alto-config-l2-local.json`
- RENAME `alto-config-l1.json` → `alto-config.json`
- RENAME `alto-config-l1-local.json` → `alto-config-local.json`

---

### 3. Deploy Scripts (`contracts/deploy/`)

#### `l1/04_ETHTLDResolver.ts`

- Remove L2 deployment guard (line 10): `if (!args?.l2Deploy) throw new Error(...)`
- Update constructor args (lines 68-69): Use L1 addresses instead:
```typescript
get("RegistryDatastore").address,  // was: args.l2Deploy.deployments.RegistryDatastore.address
get("ETHRegistry").address,        // was: args.l2Deploy.deployments.ETHRegistry.address
```

---

### 4. Test Infrastructure (`contracts/test/e2e/`)

#### `test-setup.ts` - Update types and imports

- Update imports: `CrossChainEnvironment` → `DevnetEnvironment`, `CrossChainSnapshot` → `StateSnapshot`, `setupCrossChainEnvironment` → `setupDevnet`
- Remove `setupMockRelay` import (line 3)
- Remove `setupMockRelay(env)` call (line 30)
- Remove `relay` from `TEST_GLOBALS` type and assignment (lines 16, 43)
- Remove `relay.removeListeners()` call (line 72)
- Update type declaration:
```typescript
interface ProcessEnv {
  TEST_GLOBALS?: {
    env: DevnetEnvironment;
    resetInitialState: StateSnapshot;
    setupEnv(...): void;
  };
}
```

#### `devnet.test.ts` - Simplify for single chain

- Update `env.getBlocks()` → `env.getBlock()` (lines 12-13)
- Remove L2 timestamp comparison tests (line 13, 16) - simplify to single chain
- Line 52: Remove L2 loop `for (const lx of [env.l1, env.l2])` → test with `env.deployment`
- Update all `env.l1` references to `env.deployment`

#### `resolve.test.ts` - Remove L2 tests

- Update all `env.l1` references to `env.deployment`
- Remove entire "L2" describe block (lines 267-343)

#### `migration.test.ts` - DELETE ENTIRELY

- All tests use L2 (`env.l2.contracts.ETHRegistry`, `relay.waitFor()`)

---

### 5. Files That Stay (Not Orphaned)

**Migration contracts** (`contracts/src/migration/`) - Keep
- `UnlockedMigrationController.sol`, `LockedMigrationController.sol`, etc.
- These are for V1→V2 migration on L1, not L2-specific
- Still needed for ENSv2 migration path

**`contracts/script/logger.ts`** - Keep
- Used by `exportTheGraphRegistrations.ts` (unrelated to L2)

**MockSurgeNativeBridge / BridgeController** - Already removed
- Only referenced in files we're deleting (`mockRelay.ts`, `migration.test.ts`, `testNames.ts`)
- Contracts already removed in previous refactoring

---

## Verification

1. `cd contracts && bun run devnet` - Should start L1-only devnet on port 8545
2. `cd contracts && bun run test:e2e` - E2E tests should pass
3. `docker-compose up` - Docker services should start without L2 components
4. `cd contracts && forge test` - Forge tests should continue to pass
5. `cd contracts && bun run test:hardhat` - Hardhat tests should pass
