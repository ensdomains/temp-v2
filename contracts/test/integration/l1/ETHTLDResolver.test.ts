import { shouldSupportInterfaces } from "@ensdomains/hardhat-chai-matchers-viem/behaviour";
import hre from "hardhat";
import { describe, expect, it } from "vitest";

import {
  COIN_TYPE_ETH,
  type KnownProfile,
  makeResolutions,
} from "../../utils/resolutions.js";
import { shouldSupportFeatures } from "../../utils/supportsFeatures.js";
import { dnsEncodeName, getLabelAt } from "../../utils/utils.js";
import { deployV1Fixture } from "../fixtures/deployV1Fixture.js";
import { deployV2Fixture } from "../fixtures/deployV2Fixture.js";
import { expectVar } from "../../utils/expectVar.ts";
import { encodeErrorResult, labelhash, zeroAddress } from "viem";

const network = await hre.network.connect();

async function fixture() {
  const mainnetV1 = await deployV1Fixture(network, true);
  const mainnetV2 = await deployV2Fixture(network, true);
  const ethResolver = await mainnetV2.deployDedicatedResolver();
  const ethTLDResolver = await network.viem.deployContract("ETHTLDResolver", [
    mainnetV1.nameWrapper.address,
    mainnetV1.batchGatewayProvider.address,
    ethResolver.address,
  ]);
  await mainnetV2.rootRegistry.write.setResolver([
    BigInt(labelhash("eth")),
    ethTLDResolver.address,
  ]);
  return { mainnetV1, mainnetV2, ethTLDResolver, ethResolver };
}

const testAddress = "0x8000000000000000000000000000000000000001";
const ethNames = ["test.eth", "a.b.c.test.eth"] as const;

describe("ETHTLDResolver", () => {
  shouldSupportInterfaces({
    contract: () =>
      network.networkHelpers.loadFixture(fixture).then((F) => F.ethTLDResolver),
    interfaces: [
      "IERC165",
      "IERC7996",
      "IExtendedResolver",
      "ICompositeResolver",
    ],
  });

  describe("<self>", () => {
    it("ethResolver", async () => {
      const F = await network.networkHelpers.loadFixture(fixture);
      const address = await F.ethTLDResolver.read.ethResolver();
      expectVar({ address }).toEqualAddress(F.ethResolver.address);
    });
    it("setETHResolver", async () => {
      const F = await network.networkHelpers.loadFixture(fixture);
      const resolver = await F.mainnetV2.deployDedicatedResolver();
      await F.ethTLDResolver.write.setETHResolver([resolver.address]);
      const address = await F.ethTLDResolver.read.ethResolver();
      expectVar({ address }).toEqualAddress(resolver.address);
    });
    it("resolve", async () => {
      const F = await network.networkHelpers.loadFixture(fixture);
      const kp: KnownProfile = {
        name: "eth",
        addresses: [{ coinType: COIN_TYPE_ETH, value: testAddress }],
      };
      const [res] = makeResolutions(kp);
      await F.ethResolver.write.multicall([[res.writeDedicated]]);
      const [answer, resolver] =
        await F.mainnetV2.universalResolver.read.resolve([
          dnsEncodeName(kp.name),
          res.call,
        ]);
      expectVar({ resolver }).toEqualAddress(F.ethTLDResolver.address);
      res.expect(answer);
    });
  });

  shouldSupportFeatures({
    contract: () =>
      network.networkHelpers.loadFixture(fixture).then((F) => F.ethTLDResolver),
    features: {
      RESOLVER: ["RESOLVE_MULTICALL"],
    },
  });

  describe("introspection", () => {
    it("<self>", async () => {
      const F = await network.networkHelpers.loadFixture(fixture);
      const resolverAddress = await F.ethTLDResolver.read.ethResolver();
      const dns = dnsEncodeName("eth");
      await expect(
        F.ethTLDResolver.read.requiresOffchain([dns]),
        "requiresOffchain",
      ).resolves.toStrictEqual(false);
      await expect(
        F.ethTLDResolver.read.getResolver([dns]),
        "getResolver",
      ).resolves.toStrictEqual([resolverAddress, false]);
    });
    it("not .eth", async () => {
      const F = await network.networkHelpers.loadFixture(fixture);
      const dns = dnsEncodeName("com");
      await expect(
        F.ethTLDResolver.read.requiresOffchain([dns]),
        "requiresOffchain",
      ).resolves.toStrictEqual(false);
      await expect(F.ethTLDResolver.read.getResolver([dns]))
        .toBeRevertedWithCustomError("UnreachableName")
        .withArgs([dns]);
    });
    describe("unregistered", () => {
      for (const name of ethNames) {
        it(name, async () => {
          const F = await network.networkHelpers.loadFixture(fixture);
          const dns = dnsEncodeName(name);
          await expect(
            F.ethTLDResolver.read.isActiveRegistrationV1([
              labelhash(getLabelAt(name, -2)),
            ]),
            "isActiveRegistrationV1",
          ).resolves.toStrictEqual(false);
          await expect(
            F.ethTLDResolver.read.requiresOffchain([dns]),
            "requiresOffchain",
          ).resolves.toStrictEqual(false);
          await expect(
            F.ethTLDResolver.read.getResolver([dns]),
            "getResolver",
          ).resolves.toStrictEqual([zeroAddress, false]);
        });
      }
    });
    describe("Mainnet V1", () => {
      for (const name of ethNames) {
        it(name, async () => {
          const F = await network.networkHelpers.loadFixture(fixture);
          const dns = dnsEncodeName(name);
          const { resolverAddress } = await F.mainnetV1.setupName({ name });
          await expect(
            F.ethTLDResolver.read.isActiveRegistrationV1([
              labelhash(getLabelAt(name, -2)),
            ]),
            "isActiveRegistrationV1",
          ).resolves.toStrictEqual(true);
          await expect(
            F.ethTLDResolver.read.requiresOffchain([dns]),
            "requiresOffchain",
          ).resolves.toStrictEqual(false);
          await expect(
            F.ethTLDResolver.read.getResolver([dns]),
            "getResolver",
          ).resolves.toStrictEqual([resolverAddress, false]);
        });
      }
    });
  });

  describe("unregistered", () => {
    for (const name of ethNames) {
      it(name, async () => {
        const F = await network.networkHelpers.loadFixture(fixture);
        const [res] = makeResolutions({
          name,
          addresses: [{ coinType: COIN_TYPE_ETH, value: testAddress }],
        });
        await expect(
          F.mainnetV1.universalResolver.read.resolve([
            dnsEncodeName(name),
            res.call,
          ]),
        ).toBeRevertedWithCustomError("ResolverNotFound");
        // the errors are different because:
        // V1: requireResolver() fails
        // V2: gateway to namechain, no resolver found
        await expect(
          F.mainnetV2.universalResolver.read.resolve([
            dnsEncodeName(name),
            res.call,
          ]),
        )
          .toBeRevertedWithCustomError("ResolverError")
          .withArgs([
            encodeErrorResult({
              abi: F.ethTLDResolver.abi,
              errorName: "UnreachableName",
              args: [dnsEncodeName(name)],
            }),
          ]);
      });
    }
  });

  describe("on V1", () => {
    for (const name of ethNames) {
      it(name, async () => {
        const F = await network.networkHelpers.loadFixture(fixture);
        const kp: KnownProfile = {
          name,
          addresses: [{ coinType: COIN_TYPE_ETH, value: testAddress }],
        };
        const [res] = makeResolutions(kp);
        await F.mainnetV1.setupName(kp);
        await F.mainnetV1.publicResolver.write.multicall([[res.write]]);
        const [answer, resolver] =
          await F.mainnetV2.universalResolver.read.resolve([
            dnsEncodeName(kp.name),
            res.call,
          ]);
        expectVar({ resolver }).toEqualAddress(F.ethTLDResolver.address);
        res.expect(answer);
      });
    }
  });
});
