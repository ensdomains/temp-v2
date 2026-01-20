import { artifacts, execute } from "@rocketh";
import { type RpcLog, encodeFunctionData, parseEventLogs } from "viem";
import { ROLES } from "../script/deploy-constants.js";

export default execute(
  async (
    { deploy, execute: write, get, save, namedAccounts: { deployer }, network },
    args,
  ) => {
    const nameWrapper =
      get<(typeof artifacts.NameWrapper)["abi"]>("NameWrapper");

    const batchGatewayProvider = get<(typeof artifacts.GatewayProvider)["abi"]>(
      "BatchGatewayProvider",
    );

    const ethRegistry =
      get<(typeof artifacts.PermissionedRegistry)["abi"]>("ETHRegistry");

<<<<<<< Updated upstream:contracts/deploy/l1/04_ETHTLDResolver.ts
    const bridgeController =
      get<(typeof artifacts.L1BridgeController)["abi"]>("BridgeController");
=======
    const registryDatastore =
      get<(typeof artifacts.RegistryDatastore)["abi"]>("RegistryDatastore");
>>>>>>> Stashed changes:contracts/deploy/04_ETHTLDResolver.ts

    const verifiableFactory =
      get<(typeof artifacts.VerifiableFactory)["abi"]>("VerifiableFactory");

    const dedicatedResolver =
      get<(typeof artifacts.DedicatedResolver)["abi"]>("DedicatedResolver");

    const hash = await write(verifiableFactory, {
      account: deployer,
      functionName: "deployProxy",
      args: [
        dedicatedResolver.address,
        1n,
        encodeFunctionData({
          abi: dedicatedResolver.abi,
          functionName: "initialize",
          args: [deployer, ROLES.ALL],
        }),
      ],
    });

    /// ???
    const receipt = await network.provider.request<{ logs: RpcLog[] }>({
      method: "eth_getTransactionReceipt",
      params: [hash],
    });

    const [log] = parseEventLogs({
      abi: verifiableFactory.abi,
      eventName: "ProxyDeployed",
      logs: receipt.logs,
    });

    const ethSelfResolver = await save("ETHSelfResolver", {
      ...dedicatedResolver,
      address: log.args.proxyAddress,
    });

    const ethTLDResolver = await deploy("ETHTLDResolver", {
      account: deployer,
      artifact: artifacts.ETHTLDResolver,
      args: [
        nameWrapper.address,
        batchGatewayProvider.address,
        ethRegistry.address,
        bridgeController.address,
        ethSelfResolver.address,
        args?.verifierAddress ?? "0x0000000000000000000000000000000000000000",
        registryDatastore.address,
        ethRegistry.address,
      ],
    });

    await write(ethSelfResolver, {
      account: deployer,
      functionName: "setAddr",
      args: [60n, ethTLDResolver.address],
    });
  },
  {
    tags: ["ETHTLDResolver", "l1"],
    dependencies: [
      "NameWrapper",
      "BatchGatewayProvider",
      "ETHRegistry",
<<<<<<< Updated upstream:contracts/deploy/l1/04_ETHTLDResolver.ts
      "BridgeController",
=======
      "RegistryDatastore",
>>>>>>> Stashed changes:contracts/deploy/04_ETHTLDResolver.ts
      "VerifiableFactory",
      "DedicatedResolver",
    ],
  },
);
