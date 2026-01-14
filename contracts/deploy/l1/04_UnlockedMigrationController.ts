import { artifacts, execute } from "@rocketh";

export default execute(
  async ({ deploy, get, namedAccounts: { deployer } }) => {
    const nameWrapperV1 =
      get<(typeof artifacts.NameWrapper)["abi"]>("NameWrapper");

    const ethRegistry =
      get<(typeof artifacts.ETHRegistry)["abi"]>("ETHRegistry");

    await deploy("UnlockedMigrationController", {
      account: deployer,
      artifact: artifacts.L1UnlockedMigrationController,
      args: [nameWrapperV1.address, ethRegistry.address],
    });
  },
  {
    tags: ["UnlockedMigrationController", "l1"],
    dependencies: ["ETHRegistry", "NameWrapper"],
  },
);
